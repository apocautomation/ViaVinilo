import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { INestApplication } from "@nestjs/common";
import type { PrismaClient } from "@prisma/client";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { startTestDb } from "./test-db";

let app: INestApplication;
let prisma: PrismaClient;
let stopDb: () => Promise<void>;
let storageDir = "";
const tokens = { owner: "", production: "", branch: "", ana: "", beto: "" };
let anaId = "";
let betoId = "";
let sectorId = "";

const asUser = (who: keyof typeof tokens) => ({
  get: (url: string) => request(app.getHttpServer()).get(url).set("Authorization", `Bearer ${tokens[who]}`),
  put: (url: string, body: object) => request(app.getHttpServer()).put(url).set("Authorization", `Bearer ${tokens[who]}`).send(body),
  patch: (url: string, body: object) => request(app.getHttpServer()).patch(url).set("Authorization", `Bearer ${tokens[who]}`).send(body),
  post: (url: string, body?: object) => request(app.getHttpServer()).post(url).set("Authorization", `Bearer ${tokens[who]}`).send(body),
});

function uploadJob(
  who: "ana" | "beto",
  fields: { widthCm: number; heightCm: number; copies?: number; urgent?: boolean },
) {
  const req = request(app.getHttpServer())
    .post("/app/chat/files")
    .set("Authorization", `Bearer ${tokens[who]}`)
    .field("sector", "DTF")
    .field("pickupBranch", "san-juan")
    .field("widthCm", String(fields.widthCm))
    .field("heightCm", String(fields.heightCm))
    .field("copies", String(fields.copies ?? 1));
  if (fields.urgent) req.field("urgent", "true");
  return req.attach("file", Buffer.from("fake-png-content"), { filename: "archivo.png", contentType: "image/png" });
}

beforeAll(async () => {
  const testDb = await startTestDb();
  stopDb = testDb.stop;
  storageDir = mkdtempSync(join(tmpdir(), "vv-urgency-"));
  process.env.DATABASE_URL = testDb.url;
  process.env.STORAGE_DIR = storageDir;
  process.env.JWT_SECRET = "secreto-de-prueba-de-al-menos-32-caracteres";
  process.env.APP_UPLOADS_PER_MINUTE = "100";

  const { NestFactory } = await import("@nestjs/core");
  const { AppModule } = await import("../src/app.module");
  const { PrismaService } = await import("../src/prisma/prisma.service");
  const { JwtService } = await import("@nestjs/jwt");

  app = await NestFactory.create(AppModule, { logger: false });
  await app.init();
  prisma = app.get(PrismaService);
  const jwt = app.get(JwtService);

  const sector = await prisma.sector.create({
    data: {
      code: "DTF",
      name: "DTF Textil",
      stages: {
        create: (["RECEIVED", "FILE_ERROR", "QUOTED", "PRINTED", "READY", "DELIVERED"] as const).map((status, position) => ({
          status,
          position,
        })),
      },
    },
  });
  sectorId = sector.id;

  const owner = await prisma.user.create({ data: { email: "duenio@vv.test", name: "Dueño", roles: ["OWNER"] } });
  const production = await prisma.user.create({
    data: { email: "prod@vv.test", name: "Producción", roles: ["PRODUCTION"], sectors: { create: { sectorId } } },
  });
  const branch = await prisma.user.create({ data: { email: "suc@vv.test", name: "Sucursal", roles: ["BRANCH"], branch: "san-juan" } });
  tokens.owner = await jwt.signAsync({ sub: owner.id });
  tokens.production = await jwt.signAsync({ sub: production.id });
  tokens.branch = await jwt.signAsync({ sub: branch.id });

  anaId = (await prisma.customer.create({ data: { status: "ACTIVE", firstName: "Ana" } })).id;
  betoId = (await prisma.customer.create({ data: { status: "ACTIVE", firstName: "Beto" } })).id;
  tokens.ana = await jwt.signAsync({ sub: anaId, kind: "customer" });
  tokens.beto = await jwt.signAsync({ sub: betoId, kind: "customer" });
});

beforeEach(async () => {
  await prisma.jobOrder.deleteMany();
  await prisma.appSetting.deleteMany({ where: { key: "urgency-quota" } });
});

afterAll(async () => {
  await app?.close();
  await stopDb?.();
  if (storageDir) rmSync(storageDir, { recursive: true, force: true });
});

describe("cupo de urgencia en curso (D-151)", () => {
  it("D-151: el dueño cambia el cupo y el horario; producción solo lo lee y queda auditado", async () => {
    const initial = await asUser("production").get("/settings/urgency-quota");
    expect(initial.status).toBe(200);
    expect(initial.body).toMatchObject({ maxMeters: 20, bySector: {}, boards: [{ code: "DTF", own: null, maxMeters: 20, usedMeters: 0, leftMeters: 20 }] });

    const denied = await asUser("production").put("/settings/urgency-quota", { maxMeters: 5 });
    expect(denied.status).toBe(403);

    const updated = await asUser("owner").put("/settings/urgency-quota", {
      maxMeters: 10,
      weekdayFrom: "08:00",
      weekdayTo: "15:00",
      saturdayEnabled: true,
      saturdayFrom: "08:30",
      saturdayTo: "11:30",
    });
    expect(updated.status).toBe(200);
    expect(updated.body).toMatchObject({ maxMeters: 10, weekdayFrom: "08:00", weekdayTo: "15:00", saturdayEnabled: true });

    const audit = await prisma.auditLog.findFirst({ where: { entity: "AppSetting", entityId: "urgency-quota" }, orderBy: { createdAt: "desc" } });
    expect(audit?.action).toBe("update");
  });

  it("D-151: descuenta los metros en curso sin importar cuándo entraron y libera en READY o CANCELLED", async () => {
    await asUser("owner").put("/settings/urgency-quota", { maxMeters: 5 });
    // Un urgente cargado ayer que sigue en producción ocupa 1,5 m (50 cm × 3 copias).
    const active = await prisma.jobOrder.create({
      data: {
        customerId: anaId,
        sectorId,
        status: "RECEIVED",
        source: "API",
        urgent: true,
        measure: "58 x 50 cm",
        requestedSpecs: { measures: [{ raw: "58 x 50 cm", widthCm: 58, heightCm: 50 }], copies: 3 },
        createdAt: new Date("2026-12-01T10:00:00Z"),
      },
    });
    // Uno ya listo (READY) y otro cancelado no cuentan.
    await prisma.jobOrder.createMany({
      data: [
        { customerId: anaId, sectorId, status: "READY", source: "API", urgent: true, measure: "58 x 200 cm" },
        { customerId: anaId, sectorId, status: "CANCELLED", source: "API", urgent: true, measure: "58 x 300 cm" },
      ],
    });

    const appState = await asUser("ana").get("/app/urgency?sector=DTF");
    expect(appState.status).toBe(200);
    expect(appState.body).toMatchObject({ available: true, leftMeters: 3.5 });

    const summary = await asUser("owner").get("/jobs/summary");
    expect(summary.status).toBe(200);
    expect(summary.body.urgency).toEqual([{ code: "DTF", name: expect.any(String), own: null, maxMeters: 5, usedMeters: 1.5, leftMeters: 3.5 }]);

    // Al pasar el activo a READY, libera los 1,5 m.
    await prisma.jobOrder.update({ where: { id: active.id }, data: { status: "READY" } });
    const freed = await asUser("ana").get("/app/urgency?sector=DTF");
    expect(freed.body).toMatchObject({ available: true, leftMeters: 5 });
  });

  it("D-153: el cupo propio del sector manda sobre el general; la app pregunta por el servicio elegido", async () => {
    const saved = await asUser("owner").put("/settings/urgency-quota", { maxMeters: 50, bySector: { DTF: "1", OTRO: "" } });
    expect(saved.body.bySector).toEqual({ DTF: 1 });
    expect(saved.body.boards).toEqual([expect.objectContaining({ code: "DTF", own: 1, maxMeters: 1 })]);
    expect((await asUser("ana").get("/app/urgency?sector=DTF")).body).toMatchObject({ available: true, leftMeters: 1 });
    expect((await asUser("ana").get("/app/urgency")).status).toBe(400);
    expect((await asUser("ana").get("/app/urgency?sector=NOEXISTE")).status).toBe(404);
  });

  it("D-151: sin cupo o con cupo en 0, la app no puede crear un urgente", async () => {
    await asUser("owner").put("/settings/urgency-quota", { maxMeters: 0 });
    expect((await asUser("ana").get("/app/urgency?sector=DTF")).body).toMatchObject({ available: false, reason: "disabled", leftMeters: 0 });
    expect((await uploadJob("ana", { widthCm: 58, heightCm: 50, copies: 1, urgent: true })).status).toBe(409);

    // Como Normal sí puede entrar aunque el cupo de urgencia esté en 0.
    expect((await uploadJob("ana", { widthCm: 58, heightCm: 50, copies: 1, urgent: false })).status).toBe(201);
  });

  it("D-151: con cupo justo, dos clientes a la vez: el segundo recibe 409", async () => {
    await asUser("owner").put("/settings/urgency-quota", { maxMeters: 2 });
    const [r1, r2] = await Promise.all([
      uploadJob("ana", { widthCm: 58, heightCm: 150, copies: 1, urgent: true }),
      uploadJob("beto", { widthCm: 58, heightCm: 150, copies: 1, urgent: true }),
    ]);
    expect([r1.status, r2.status].sort()).toEqual([201, 409]);
  });

  it("D-151: editar un urgente en curso superando el cupo devuelve 409", async () => {
    await asUser("owner").put("/settings/urgency-quota", { maxMeters: 2 });
    const created = await uploadJob("ana", { widthCm: 58, heightCm: 100, copies: 1, urgent: true });
    expect(created.status).toBe(201);
    const num = Number(created.body.job.label.replace(/\D/g, ""));

    const tooBig = await request(app.getHttpServer())
      .post(`/app/jobs/${num}/edit`)
      .set("Authorization", `Bearer ${tokens.ana}`)
      .field("copies", "3");
    expect(tooBig.status).toBe(409);

    // Dentro del cupo (2 copias = 2 m) sí entra.
    const ok = await request(app.getHttpServer())
      .post(`/app/jobs/${num}/edit`)
      .set("Authorization", `Bearer ${tokens.ana}`)
      .field("copies", "2");
    expect(ok.status).toBe(200);
  });

  it("D-151: volver a pedir un cancelado permite elegir normal o urgente respetando el cupo", async () => {
    await asUser("owner").put("/settings/urgency-quota", { maxMeters: 2 });
    const job = await prisma.jobOrder.create({
      data: {
        customerId: anaId,
        sectorId,
        status: "CANCELLED",
        source: "API",
        urgent: true,
        measure: "58 x 150 cm",
        requestedSpecs: { measures: [{ raw: "58 x 150 cm", widthCm: 58, heightCm: 150 }], copies: 1 },
      },
    });
    // Ocupamos 1 m con otro urgente -> queda 1 m libre.
    await prisma.jobOrder.create({
      data: { customerId: betoId, sectorId, status: "RECEIVED", source: "API", urgent: true, measure: "58 x 100 cm" },
    });

    // Reordenar como urgente de 1,5 m supera el 1 m libre -> 409.
    expect((await asUser("ana").post(`/app/jobs/${job.number}/reorder`, { urgent: true })).status).toBe(409);
    // Reordenar como normal sí entra y quita la marca de urgente.
    const ok = await asUser("ana").post(`/app/jobs/${job.number}/reorder`, { urgent: false });
    expect(ok.status).toBe(200);
    const reloaded = await prisma.jobOrder.findUniqueOrThrow({ where: { id: job.id } });
    expect(reloaded.status).toBe("RECEIVED");
    expect(reloaded.urgent).toBe(false);
  });

  it("D-151: el equipo marca/desmarca urgente respetando el cupo (no el horario), bloquea Sucursal y audita", async () => {
    // Ventana horaria cerrada (00:00-00:01) pero con 2 m de cupo: el equipo igual puede marcar urgente.
    await asUser("owner").put("/settings/urgency-quota", { maxMeters: 2, weekdayFrom: "00:00", weekdayTo: "00:01" });
    const job = await prisma.jobOrder.create({
      data: { customerId: anaId, sectorId, status: "RECEIVED", source: "EMAIL", urgent: false, measure: "58 x 150 cm" },
    });
    const big = await prisma.jobOrder.create({
      data: { customerId: betoId, sectorId, status: "RECEIVED", source: "EMAIL", urgent: false, measure: "58 x 100 cm" },
    });

    // Sucursal no puede cambiar urgencia.
    expect((await asUser("branch").patch(`/jobs/${job.id}/urgent`, { urgent: true })).status).toBe(403);
    // Producción sí puede si entra en los metros.
    const marked = await asUser("production").patch(`/jobs/${job.id}/urgent`, { urgent: true });
    expect(marked.status).toBe(200);
    expect(marked.body.urgent).toBe(true);

    // El segundo pedido de 1 m supera los 0,5 m libres -> 409.
    expect((await asUser("owner").patch(`/jobs/${big.id}/urgent`, { urgent: true })).status).toBe(409);

    // Al desmarcar el primero se libera el cupo y el segundo entra.
    expect((await asUser("production").patch(`/jobs/${job.id}/urgent`, { urgent: false })).status).toBe(200);
    expect((await asUser("owner").patch(`/jobs/${big.id}/urgent`, { urgent: true })).status).toBe(200);

    const audits = await prisma.auditLog.findMany({ where: { entity: "JobOrder", action: "urgent" } });
    expect(audits).toHaveLength(3);
  });
});
