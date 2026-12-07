import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { INestApplication } from "@nestjs/common";
import type { PrismaClient } from "@prisma/client";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestDb } from "./test-db";

let app: INestApplication;
let prisma: PrismaClient;
let stopDb: () => Promise<void>;
const storageDir = mkdtempSync(join(tmpdir(), "vv-api-edit-"));
const tokens = { ana: "", beto: "" };
let anaId = "";
let sectorId = "";
const variants = { glitter: "", dorado: "", otherSector: "" };

const edit = (who: keyof typeof tokens, n: number) => request(app.getHttpServer()).post(`/app/jobs/${n}/edit`).set("Authorization", `Bearer ${tokens[who]}`);
const png = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");

beforeAll(async () => {
  const testDb = await startTestDb();
  stopDb = testDb.stop;
  process.env.DATABASE_URL = testDb.url;
  process.env.JWT_SECRET = "secreto-de-prueba-de-al-menos-32-caracteres";
  process.env.STORAGE_DIR = storageDir;
  const { NestFactory } = await import("@nestjs/core");
  const { AppModule } = await import("../src/app.module");
  const { PrismaService } = await import("../src/prisma/prisma.service");
  const { JwtService } = await import("@nestjs/jwt");
  app = await NestFactory.create(AppModule, { logger: false });
  await app.init();
  prisma = app.get(PrismaService);
  const jwt = app.get(JwtService);
  anaId = (await prisma.customer.create({ data: { status: "ACTIVE", firstName: "Ana" } })).id;
  const betoId = (await prisma.customer.create({ data: { status: "ACTIVE", firstName: "Beto" } })).id;
  tokens.ana = await jwt.signAsync({ sub: anaId, kind: "customer" });
  tokens.beto = await jwt.signAsync({ sub: betoId, kind: "customer" });
  const sector = await prisma.sector.create({
    data: { code: "DTF", name: "DTF Textil", stages: { create: (["RECEIVED", "QUOTED", "DEPOSIT_RECEIVED", "PRINTED", "READY", "DELIVERED"] as const).map((status, position) => ({ status, position })) } },
  });
  sectorId = sector.id;
  const other = await prisma.sector.create({ data: { code: "SUBLIMACION", name: "Sublimación" } });
  variants.glitter = (await prisma.sectorVariant.create({ data: { sectorId, code: "GLI", name: "Glitter" } })).id;
  variants.dorado = (await prisma.sectorVariant.create({ data: { sectorId, code: "DOR", name: "Dorado" } })).id;
  variants.otherSector = (await prisma.sectorVariant.create({ data: { sectorId: other.id, code: "SET", name: "Jersey Set" } })).id;
});

afterAll(async () => {
  await app?.close();
  await stopDb?.();
  rmSync(storageDir, { recursive: true, force: true });
});

const receivedJob = () =>
  prisma.jobOrder.create({
    data: {
      customerId: anaId,
      sectorId,
      variantId: variants.glitter,
      status: "RECEIVED",
      source: "API",
      measure: "58 x 100 cm",
      fileCheck: { verdict: "ok" },
      requestedSpecs: { channel: "app", copies: 1, note: "primera" },
      files: { create: { filename: "viejo.png", storageKey: `test/${Math.random()}/viejo.png`, sizeBytes: 10n, mime: "image/png", checksum: "x" } },
    },
  });

describe("el cliente modifica su pedido desde la app (D-120)", () => {
  it("D-120: cambia medida, material y archivo de un pedido en 'Archivo recibido', y el archivo se vuelve a controlar", async () => {
    const job = await receivedJob();
    const res = await edit("ana", job.number)
      .field("widthCm", "58")
      .field("heightCm", "200")
      .field("variant", variants.dorado)
      .field("fileMode", "replace")
      .attach("file", png, "logo nuevo.png");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: "RECEIVED", measure: "58 x 200 cm", material: "Dorado", files: [{ name: "logo nuevo.png" }] });

    const after = await prisma.jobOrder.findUniqueOrThrow({ where: { id: job.id }, include: { files: true, events: true } });
    expect(after).toMatchObject({ status: "RECEIVED", measure: "58 x 200 cm", variantId: variants.dorado, fileCheck: null });
    // El archivo anterior no se borra: queda en el pedido como reemplazado.
    expect(after.files.map((f) => [f.filename, f.deletedAt !== null]).sort()).toEqual([["logo nuevo.png", false], ["viejo.png", true]]);
    expect(after.requestedSpecs).toMatchObject({ note: "primera", measures: [{ raw: "58 x 200 cm", widthCm: 58, heightCm: 200 }] });
    expect(after.events.at(-1)).toMatchObject({
      fromStatus: "RECEIVED",
      toStatus: "RECEIVED",
      notifiedCustomer: true,
      note: "Modificado por el cliente desde la app: Medida: 58 x 200 cm · Opción de impresión: Dorado · Archivo nuevo: logo nuevo.png (reemplaza a viejo.png)",
    });
    expect(await prisma.auditLog.count({ where: { entity: "JobOrder", entityId: job.id, action: "customer_edit" } })).toBe(1);
    const conv = await prisma.conversation.findUniqueOrThrow({ where: { customerId: anaId }, include: { messages: true } });
    expect(conv.staffUnread).toBe(1);
    expect(conv.messages.at(-1)).toMatchObject({ direction: "IN", channel: "APP", jobId: job.id, attachments: [{ name: "logo nuevo.png" }] });
    expect(conv.messages.at(-1)!.body).toMatch(/^Modifiqué el pedido VV-\d{6}:\nMedida: 58 x 200 cm\n/);
  });

  it("D-120: una aclaración queda en el pedido; sumar un archivo no saca los otros", async () => {
    const job = await receivedJob();
    expect((await edit("ana", job.number).field("note", "el fondo va blanco")).status).toBe(200);
    let after = await prisma.jobOrder.findUniqueOrThrow({ where: { id: job.id } });
    expect(after.status).toBe("RECEIVED");
    expect(after.requestedSpecs).toMatchObject({ note: "primera\nel fondo va blanco" });

    expect((await edit("ana", job.number).field("fileMode", "add").attach("file", png, "dorso.png")).status).toBe(200);
    after = await prisma.jobOrder.findUniqueOrThrow({ where: { id: job.id } });
    expect(after.status).toBe("RECEIVED");
    expect(await prisma.jobFile.count({ where: { jobId: job.id, deletedAt: null } })).toBe(2);
  });

  it("D-159: solo el dueño del pedido, en 'Archivo recibido', con un material de ese servicio y con algún cambio", async () => {
    const job = await receivedJob();
    expect((await edit("beto", job.number).field("note", "x")).status).toBe(404);
    expect((await edit("ana", job.number).field("variant", variants.otherSector)).status).toBe(400);
    expect((await edit("ana", job.number).field("widthCm", "58").field("heightCm", "100")).status).toBe(400);
    expect((await edit("ana", job.number).attach("file", png, "sin-modo.png")).status).toBe(400);
    for (const status of ["QUOTED", "FILE_ERROR", "DEPOSIT_RECEIVED"] as const) {
      await prisma.jobOrder.update({ where: { id: job.id }, data: { status } });
      const late = await edit("ana", job.number).field("note", "x");
      expect(late.status).toBe(409);
      expect(late.body.message).toBe("Este pedido ya no se puede modificar desde la app: escribinos por el chat.");
      expect((await prisma.jobOrder.findUniqueOrThrow({ where: { id: job.id } })).status).toBe(status);
      const shown = (await request(app.getHttpServer()).get(`/app/jobs/${job.number}`).set("Authorization", `Bearer ${tokens.ana}`)).body;
      expect(shown).toMatchObject({ canEdit: false, canCancel: status !== "DEPOSIT_RECEIVED" });
    }
  });

  it("D-120: una cuenta bloqueada no modifica pedidos: la sesión de la app ya no la deja entrar", async () => {
    const job = await receivedJob();
    await prisma.customer.update({ where: { id: anaId }, data: { status: "BLOCKED" } });
    expect((await edit("ana", job.number).field("note", "x")).status).toBe(401);
    await prisma.customer.update({ where: { id: anaId }, data: { status: "ACTIVE" } });
  });
});
