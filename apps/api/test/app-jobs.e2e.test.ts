import { ThrottlerStorage } from "@nestjs/throttler";
import type { INestApplication } from "@nestjs/common";
import type { PrismaClient } from "@prisma/client";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestDb } from "./test-db";

let app: INestApplication;
let prisma: PrismaClient;
let stopDb: () => Promise<void>;
const tokens = { ana: "", beto: "", staff: "" };
let anaId = "";
let betoId = "";
let sectorId = "";

const get = (who: keyof typeof tokens, url: string) => request(app.getHttpServer()).get(url).set("Authorization", `Bearer ${tokens[who]}`);

beforeAll(async () => {
  const testDb = await startTestDb();
  stopDb = testDb.stop;
  process.env.DATABASE_URL = testDb.url;
  process.env.JWT_SECRET = "secreto-de-prueba-de-al-menos-32-caracteres";
  const { NestFactory } = await import("@nestjs/core");
  const { AppModule } = await import("../src/app.module");
  const { PrismaService } = await import("../src/prisma/prisma.service");
  const { JwtService } = await import("@nestjs/jwt");
  app = await NestFactory.create(AppModule, { logger: false });
  await app.init();
  prisma = app.get(PrismaService);
  const jwt = app.get(JwtService);

  const owner = await prisma.user.create({ data: { email: "duena@viavinilo.test", name: "Dueña", roles: ["OWNER"] } });
  tokens.staff = await jwt.signAsync({ sub: owner.id });
  anaId = (await prisma.customer.create({ data: { status: "ACTIVE", firstName: "Ana" } })).id;
  betoId = (await prisma.customer.create({ data: { status: "ACTIVE", firstName: "Beto" } })).id;
  tokens.ana = await jwt.signAsync({ sub: anaId, kind: "customer" });
  tokens.beto = await jwt.signAsync({ sub: betoId, kind: "customer" });

  const sector = await prisma.sector.create({
    data: {
      code: "SUBLIMACION",
      name: "Sublimación",
      stages: { create: (["RECEIVED", "FILE_ERROR", "QUOTED", "DEPOSIT_RECEIVED", "PRINTED", "CALENDERING", "READY", "DELIVERED"] as const).map((status, position) => ({ status, position })) },
    },
  });
  sectorId = sector.id;
});

afterAll(async () => {
  await app?.close();
  await stopDb?.();
});

describe("pedidos del cliente en la app (D-069)", () => {
  let quotedNumber = 0;

  it("D-069: sin sesión de cliente no se ven pedidos; el personal tampoco entra por acá", async () => {
    expect((await request(app.getHttpServer()).get("/app/jobs")).status).toBe(401);
    expect((await get("staff", "/app/jobs")).status).toBe(401);
  });

  it("D-069: un cliente sin pedidos ve la lista vacía", async () => {
    expect((await get("ana", "/app/jobs")).body).toEqual({ orders: [] });
  });

  it("D-069: el cliente ve su pedido con el estado, la medida, el precio y la hora estimada del tablero", async () => {
    const job = await prisma.jobOrder.create({
      data: {
        customerId: anaId,
        sectorId,
        status: "QUOTED",
        source: "EMAIL",
        description: "Tela tropical",
        measure: "150 × 300 cm",
        quotedAmount: "84500.50",
        depositRequired: true,
        depositAmount: "42250.25",
        estimatedReadyAt: new Date("2026-11-23T15:00:00Z"),
        files: { create: { filename: "tropical.png", storageKey: "k1", sizeBytes: 2_500_000n, mime: "image/png", checksum: "x" } },
        events: {
          create: [
            { toStatus: "RECEIVED", createdAt: new Date("2026-11-20T12:00:00Z") },
            { fromStatus: "RECEIVED", toStatus: "QUOTED", note: "Nota interna: cliente moroso", createdAt: new Date("2026-11-20T13:00:00Z") },
          ],
        },
      },
    });
    quotedNumber = job.number;
    const res = await get("ana", "/app/jobs");
    expect(res.body.orders).toHaveLength(1);
    const o = res.body.orders[0];
    expect(o).toMatchObject({
      id: String(job.number),
      num: `VV-${String(job.number).padStart(6, "0")}`,
      sector: "Sublimación",
      desc: "Tela tropical",
      measure: "150 × 300 cm",
      status: "QUOTED",
      amount: "84500.5",
      depositRequired: true,
      depositAmount: "42250.25",
      depositPaid: false,
      channel: "Mail",
      error: null,
    });
    expect(o.readyAt).toBe("2026-11-23T15:00:00.000Z");
    // Con seña, el recorrido incluye "Seña recibida"; nunca "Archivo con error" como paso.
    expect(o.steps).toEqual(["RECEIVED", "QUOTED", "DEPOSIT_RECEIVED", "PRINTED", "CALENDERING", "READY", "DELIVERED"]);
    expect(o.files).toEqual([{ name: "tropical.png", size: "2,4 MB", available: true }]);
    expect(o.history.map((h: { status: string }) => h.status)).toEqual(["RECEIVED", "QUOTED"]);
  });

  it("D-069: nunca salen notas internas, quién lo movió ni datos del sistema", async () => {
    const raw = JSON.stringify((await get("ana", `/app/jobs/${quotedNumber}`)).body);
    expect(raw).not.toMatch(/moroso|Nota interna|storageKey|checksum|userId|fileCheck|customerId/);
  });

  it("D-069: un cliente no ve los pedidos de otro, ni en la lista ni por número", async () => {
    expect((await get("beto", "/app/jobs")).body.orders).toEqual([]);
    const other = await get("beto", `/app/jobs/${quotedNumber}`);
    expect(other.status).toBe(404);
    expect((await get("beto", "/app/jobs/999999")).body.message).toBe(other.body.message);
  });

  it("D-069: sin seña, el recorrido no muestra el paso de la seña", async () => {
    const job = await prisma.jobOrder.create({ data: { customerId: betoId, sectorId, status: "RECEIVED", source: "API" } });
    const o = (await get("beto", `/app/jobs/${job.number}`)).body;
    expect(o.steps).toEqual(["RECEIVED", "QUOTED", "PRINTED", "CALENDERING", "READY", "DELIVERED"]);
    expect(o.channel).toBe("App");
    expect(o.amount).toBeNull();
    // Sin eventos todavía: "recibido" se toma de la fecha del pedido.
    expect(o.history).toHaveLength(1);
  });

  it("D-158: un pedido que llegó por mail sin asunto se ve con el nombre de su archivo", async () => {
    const file = { filename: "Logo Remera Club.pdf", storageKey: "d158-app", sizeBytes: 100n, mime: "application/pdf", checksum: "x" };
    const job = await prisma.jobOrder.create({ data: { customerId: betoId, sectorId, status: "RECEIVED", source: "EMAIL", files: { create: file } } });
    expect((await get("beto", `/app/jobs/${job.number}`)).body.desc).toBe("Logo Remera Club.pdf");
    const listed = (await get("beto", "/app/jobs")).body.orders.find((o: { num: string }) => o.num === `VV-${String(job.number).padStart(6, "0")}`);
    expect(listed.desc).toBe("Logo Remera Club.pdf");
  });

  it("D-069: con el archivo con error ve el motivo que eligió el operador", async () => {
    const reason = await prisma.fileErrorReason.create({ data: { code: "BAJA_RES", label: "Baja resolución", sortOrder: 1 } });
    const job = await prisma.jobOrder.create({
      data: { customerId: betoId, sectorId, status: "FILE_ERROR", source: "EMAIL", events: { create: [{ toStatus: "RECEIVED" }, { fromStatus: "RECEIVED", toStatus: "FILE_ERROR", reasonId: reason.id, note: "interno" }] } },
    });
    const o = (await get("beto", `/app/jobs/${job.number}`)).body;
    expect(o.status).toBe("FILE_ERROR");
    expect(o.error).toBe("Baja resolución");
  });

  it("D-166: un pedido en espera no le muestra un error del archivo, sino el motivo de la espera", async () => {
    const reason = await prisma.fileErrorReason.create({ data: { code: "D166_TELA", label: "Esperando tela del cliente", onHold: true, sortOrder: 2 } });
    const job = await prisma.jobOrder.create({
      data: { customerId: betoId, sectorId, status: "FILE_ERROR", onHold: true, source: "EMAIL", events: { create: [{ fromStatus: "RECEIVED", toStatus: "FILE_ERROR", reasonId: reason.id }] } },
    });
    const o = (await get("beto", `/app/jobs/${job.number}`)).body;
    expect(o).toMatchObject({ status: "FILE_ERROR", error: null, onHold: "Esperando tela del cliente" });
  });

  it("D-168: descargado y preparado son pasos del taller: el cliente sigue viendo 'Archivo recibido', con su fecha", async () => {
    const received = new Date("2026-12-01T12:00:00Z");
    const job = await prisma.jobOrder.create({
      data: {
        customerId: betoId,
        sectorId,
        status: "PREPARED",
        source: "EMAIL",
        createdAt: received,
        events: { create: [{ toStatus: "RECEIVED", createdAt: received }, { fromStatus: "RECEIVED", toStatus: "DOWNLOADED" }, { fromStatus: "DOWNLOADED", toStatus: "PREPARED" }] },
      },
    });
    const o = (await get("beto", `/app/jobs/${job.number}`)).body;
    expect(o.status).toBe("RECEIVED");
    expect(o.steps).not.toContain("DOWNLOADED");
    expect(o.steps).not.toContain("PREPARED");
    expect(o.history).toEqual([{ status: "RECEIVED", at: received.toISOString() }]);
  });

  it("D-069: con el alta pendiente, el cliente ve su pedido como recibido", async () => {
    const job = await prisma.jobOrder.create({ data: { customerId: betoId, sectorId, status: "PENDING_SIGNUP", source: "EMAIL" } });
    expect((await get("beto", `/app/jobs/${job.number}`)).body.status).toBe("RECEIVED");
  });

  it("D-069: no se muestran los pedidos cancelados ni los borrados; los entregados van al final", async () => {
    await prisma.jobOrder.create({ data: { customerId: anaId, sectorId, status: "CANCELLED", source: "EMAIL" } });
    await prisma.jobOrder.create({ data: { customerId: anaId, sectorId, status: "RECEIVED", source: "EMAIL", deletedAt: new Date() } });
    await prisma.jobOrder.create({ data: { customerId: anaId, sectorId, status: "DELIVERED", source: "EMAIL", deliveredAt: new Date() } });
    // D-075: los cancelados se ven (hasta que el dueño lo apague); los borrados, nunca.
    const statuses = (await get("ana", "/app/jobs")).body.orders.map((o: { status: string }) => o.status).sort();
    expect(statuses).toEqual(["CANCELLED", "DELIVERED", "QUOTED"]);
  });

  it("D-073: si el dueño apaga 'mostrar cancelados', el cliente deja de verlos", async () => {
    const cancelled = await prisma.jobOrder.findFirstOrThrow({ where: { customerId: anaId, status: "CANCELLED" } });
    expect((await get("ana", `/app/jobs/${cancelled.number}`)).body).toMatchObject({ status: "CANCELLED", canReorder: true, canCancel: false });
    expect((await get("beto", `/app/jobs/${cancelled.number}`)).status).toBe(404);
    await prisma.appSetting.create({ data: { key: "alerts", value: { unansweredMinutes: 30, unquotedHours: 4, pendingSignupHours: 24, showCancelledToCustomer: false } } });
    expect((await get("ana", `/app/jobs/${cancelled.number}`)).status).toBe(404);
    expect((await get("ana", "/app/jobs")).body.orders.map((o: { status: string }) => o.status)).not.toContain("CANCELLED");
    await prisma.appSetting.delete({ where: { key: "alerts" } });
  });

  it("D-074: el cliente cancela su pedido mientras está en cotización o antes; el equipo se entera", async () => {
    const post = (who: "ana" | "beto", n: number) => request(app.getHttpServer()).post(`/app/jobs/${n}/cancel`).set("Authorization", `Bearer ${tokens[who]}`);
    const quoted = await prisma.jobOrder.create({ data: { customerId: betoId, sectorId, status: "QUOTED", source: "EMAIL", quotedAmount: "1000" } });
    expect((await get("beto", `/app/jobs/${quoted.number}`)).body.canCancel).toBe(true);
    // Otro cliente no puede cancelarlo.
    expect((await post("ana", quoted.number)).status).toBe(404);
    expect((await post("beto", quoted.number)).status).toBe(200);

    const after = await prisma.jobOrder.findUniqueOrThrow({ where: { id: quoted.id }, include: { events: true } });
    expect(after.status).toBe("CANCELLED");
    expect(after.events.at(-1)).toMatchObject({ fromStatus: "QUOTED", toStatus: "CANCELLED", note: "Cancelado por el cliente desde la app", userId: null });
    expect(await prisma.auditLog.count({ where: { entity: "JobOrder", entityId: quoted.id, action: "customer_cancel" } })).toBe(1);
    const conv = await prisma.conversation.findUniqueOrThrow({ where: { customerId: betoId }, include: { messages: true } });
    expect(conv.staffUnread).toBe(1);
    expect(conv.messages.at(-1)).toMatchObject({ direction: "IN", channel: "APP", jobId: quoted.id });
    // Repetirlo no hace nada ni avisa de nuevo.
    expect((await post("beto", quoted.number)).status).toBe(200);
    expect((await prisma.conversation.findUniqueOrThrow({ where: { customerId: betoId } })).staffUnread).toBe(1);
  });

  it("D-074: con la seña pagada, impreso o listo ya no puede cancelarlo desde la app", async () => {
    for (const status of ["DEPOSIT_RECEIVED", "PRINTED", "CALENDERING", "READY", "DELIVERED"] as const) {
      const job = await prisma.jobOrder.create({ data: { customerId: betoId, sectorId, status, source: "EMAIL" } });
      expect((await get("beto", `/app/jobs/${job.number}`)).body.canCancel).toBe(false);
      const res = await request(app.getHttpServer()).post(`/app/jobs/${job.number}/cancel`).set("Authorization", `Bearer ${tokens.beto}`);
      expect(res.status).toBe(409);
      expect((await prisma.jobOrder.findUniqueOrThrow({ where: { id: job.id } })).status).toBe(status);
    }
  });

  it("D-119: si ya no puede cancelar, le dice por qué y a quién recurrir, con el contacto de la sucursal del servicio", async () => {
    // Los tests de arriba ya gastaron el límite de cancelaciones por minuto (es por IP).
    const throttle = app.get(ThrottlerStorage) as unknown as { storage: Map<string, unknown>; hitExpirations: Map<string, unknown> };
    throttle.storage.clear();
    throttle.hitExpirations.clear();
    const contacts = { chile: { whatsapp: "+5493875550100", phone: "387 555-0101" }, "san-juan": { whatsapp: "+5493875550200", phone: "387 555-0201" } };
    await prisma.appSetting.create({ data: { key: "branch-contacts", value: contacts } });
    const cases = [
      ["DEPOSIT_RECEIVED", { text: "Este pedido ya tiene la seña paga. Para cancelarlo escribinos por WhatsApp al 387 555-0100.", whatsappUrl: "https://wa.me/5493875550100", phone: null }],
      ["PRINTED", { text: "Tu pedido ya está en impresión y no se puede cancelar desde acá. Si necesitás frenarlo, llamanos al 387 555-0101.", whatsappUrl: null, phone: "387 555-0101" }],
      ["READY", { text: "Tu pedido ya está hecho, así que no se puede cancelar.", whatsappUrl: null, phone: null }],
    ] as const;
    for (const [status, blocked] of cases) {
      // Sublimación se hace en Av. Chile: le toca el contacto de esa sucursal.
      const job = await prisma.jobOrder.create({ data: { customerId: anaId, sectorId, status, source: "EMAIL" } });
      expect((await get("ana", `/app/jobs/${job.number}`)).body).toMatchObject({ canCancel: false, cancelBlocked: blocked });
      const res = await request(app.getHttpServer()).post(`/app/jobs/${job.number}/cancel`).set("Authorization", `Bearer ${tokens.ana}`);
      expect(res.status).toBe(409);
      expect(res.body.message).toBe(blocked.text);
    }
    const quoted = await prisma.jobOrder.create({ data: { customerId: anaId, sectorId, status: "QUOTED", source: "EMAIL" } });
    expect((await get("ana", `/app/jobs/${quoted.number}`)).body).toMatchObject({ canCancel: true, cancelBlocked: null });
    await prisma.appSetting.delete({ where: { key: "branch-contacts" } });
  });

  it("D-075: el cliente vuelve a pedir un pedido cancelado: mismo número y archivos, vuelve a 'Archivo recibido'", async () => {
    const post = (who: "ana" | "beto", n: number, body: object = {}) => request(app.getHttpServer()).post(`/app/jobs/${n}/reorder`).set("Authorization", `Bearer ${tokens[who]}`).send(body);
    const job = await prisma.jobOrder.create({
      data: {
        customerId: betoId,
        sectorId,
        status: "CANCELLED",
        source: "EMAIL",
        measure: "58 x 100 cm",
        quotedAmount: "5000",
        requestedSpecs: { measures: [{ raw: "58 x 100 cm", widthCm: 58, heightCm: 100 }] },
        fileCheck: { verdict: "ok", detail: "x" },
        files: { create: { filename: "a.png", storageKey: "k-reorder", sizeBytes: 10n, mime: "image/png", checksum: "x" } },
      },
    });
    const unreadBefore = (await prisma.conversation.findUniqueOrThrow({ where: { customerId: betoId } })).staffUnread;
    // Otro cliente no puede.
    expect((await post("ana", job.number)).status).toBe(404);
    expect((await post("beto", job.number)).status).toBe(200);

    const after = await prisma.jobOrder.findUniqueOrThrow({ where: { id: job.id }, include: { events: true, files: true } });
    expect(after).toMatchObject({ status: "RECEIVED", number: job.number, measure: "58 x 100 cm", fileCheck: null });
    expect(after.files).toHaveLength(1);
    expect(after.events.at(-1)).toMatchObject({ fromStatus: "CANCELLED", toStatus: "RECEIVED", note: "Vuelto a pedir por el cliente desde la app" });
    expect(await prisma.auditLog.count({ where: { entityId: job.id, action: "customer_reorder" } })).toBe(1);
    expect((await prisma.conversation.findUniqueOrThrow({ where: { customerId: betoId } })).staffUnread).toBe(unreadBefore + 1);
    // Ya no está cancelado: no se puede pedir de nuevo dos veces.
    expect((await post("beto", job.number)).status).toBe(409);
  });

  it("D-206: un cancelado sin su archivo guardado no se vuelve a pedir; uno que vino por link, sí", async () => {
    const cancelled = (purgedAt: Date | null, key: string | null) =>
      prisma.jobOrder.create({
        data: {
          customerId: betoId,
          sectorId,
          status: "CANCELLED",
          source: "EMAIL",
          ...(key && { files: { create: { filename: "a.png", storageKey: key, sizeBytes: 10n, mime: "image/png", checksum: key, purgedAt } } }),
        },
      });
    const reorder = (n: number) => request(app.getHttpServer()).post(`/app/jobs/${n}/reorder`).set("Authorization", `Bearer ${tokens.beto}`).send({});
    const purged = await cancelled(new Date(), "k-purged");
    const linkOnly = await cancelled(null, null);

    expect((await get("beto", `/app/jobs/${purged.number}`)).body).toMatchObject({ status: "CANCELLED", canReorder: false, files: [{ available: false }] });
    const res = await reorder(purged.number);
    expect(res.status).toBe(409);
    expect(res.body.message).toContain("Ya no guardamos el archivo");
    expect((await prisma.jobOrder.findUniqueOrThrow({ where: { id: purged.id } })).status).toBe("CANCELLED");
    expect((await reorder(linkOnly.number)).status).toBe(200);
  });

  it("D-075: puede modificarlo al volver a pedirlo: la medida nueva y la aclaración le llegan al equipo", async () => {
    const job = await prisma.jobOrder.create({
      data: { customerId: betoId, sectorId, status: "CANCELLED", source: "EMAIL", measure: "58 x 100 cm", requestedSpecs: { subject: "Pedido", measures: [{ raw: "58 x 100 cm", widthCm: 58, heightCm: 100 }] } },
    });
    const res = await request(app.getHttpServer())
      .post(`/app/jobs/${job.number}/reorder`)
      .set("Authorization", `Bearer ${tokens.beto}`)
      .send({ measure: "58 x 150 cm", note: "Ahora son 20 copias" });
    expect(res.status).toBe(200);
    const after = await prisma.jobOrder.findUniqueOrThrow({ where: { id: job.id }, include: { events: true } });
    expect(after.measure).toBe("58 x 150 cm");
    expect(after.requestedSpecs).toMatchObject({ subject: "Pedido", measures: [], note: "Medida: 58 x 150 cm · Ahora son 20 copias" });
    expect(after.events.at(-1)?.note).toContain("con cambios: Medida: 58 x 150 cm · Ahora son 20 copias");
    const last = await prisma.message.findFirstOrThrow({ where: { jobId: job.id }, orderBy: { createdAt: "desc" } });
    expect(last.body).toContain("Cambios: Medida: 58 x 150 cm · Ahora son 20 copias");
    // Un texto demasiado largo se rechaza.
    const again = await prisma.jobOrder.create({ data: { customerId: betoId, sectorId, status: "CANCELLED", source: "EMAIL" } });
    expect((await request(app.getHttpServer()).post(`/app/jobs/${again.number}/reorder`).set("Authorization", `Bearer ${tokens.beto}`).send({ note: "x".repeat(501) })).status).toBe(400);
  });

  it("D-075: solo se vuelve a pedir lo cancelado; un cliente bloqueado no puede", async () => {
    const open = await prisma.jobOrder.create({ data: { customerId: betoId, sectorId, status: "PRINTED", source: "EMAIL" } });
    expect((await request(app.getHttpServer()).post(`/app/jobs/${open.number}/reorder`).set("Authorization", `Bearer ${tokens.beto}`).send({})).status).toBe(409);
    const blocked = await prisma.customer.create({ data: { status: "BLOCKED", firstName: "Caro" } });
    const { JwtService } = await import("@nestjs/jwt");
    const token = await app.get(JwtService).signAsync({ sub: blocked.id, kind: "customer" });
    const job = await prisma.jobOrder.create({ data: { customerId: blocked.id, sectorId, status: "CANCELLED", source: "EMAIL" } });
    const res = await request(app.getHttpServer()).post(`/app/jobs/${job.number}/reorder`).set("Authorization", `Bearer ${token}`).send({});
    expect([401, 403]).toContain(res.status);
    expect((await prisma.jobOrder.findUniqueOrThrow({ where: { id: job.id } })).status).toBe("CANCELLED");
  });

  it("D-190: el cliente borra de su app un pedido entregado; el pedido sigue en el sistema", async () => {
    const hide = (who: "ana" | "beto", n: number) => request(app.getHttpServer()).post(`/app/jobs/${n}/hide`).set("Authorization", `Bearer ${tokens[who]}`);
    const delivered = await prisma.jobOrder.create({ data: { customerId: anaId, sectorId, status: "DELIVERED", source: "EMAIL", quotedAmount: "5000" } });
    expect((await get("ana", `/app/jobs/${delivered.number}`)).body.canHide).toBe(true);
    // Otro cliente no puede borrarlo.
    expect((await hide("beto", delivered.number)).status).toBe(404);
    expect((await hide("ana", delivered.number)).status).toBe(200);

    expect((await get("ana", `/app/jobs/${delivered.number}`)).status).toBe(404);
    expect((await get("ana", "/app/jobs")).body.orders.map((o: { id: string }) => o.id)).not.toContain(String(delivered.number));
    const after = await prisma.jobOrder.findUniqueOrThrow({ where: { id: delivered.id } });
    expect(after).toMatchObject({ status: "DELIVERED", deletedAt: null });
    expect(after.hiddenByCustomerAt).not.toBeNull();
    expect(await prisma.auditLog.count({ where: { entity: "JobOrder", entityId: delivered.id, action: "customer_hide" } })).toBe(1);
    // El equipo lo sigue viendo.
    expect((await get("staff", `/jobs/${delivered.id}`)).status).toBe(200);
    // Repetirlo no hace nada.
    expect((await hide("ana", delivered.number)).status).toBe(200);
    expect(await prisma.auditLog.count({ where: { entity: "JobOrder", entityId: delivered.id, action: "customer_hide" } })).toBe(1);
  });

  it("D-190: un pedido que todavía no se entregó no se puede borrar", async () => {
    for (const status of ["RECEIVED", "QUOTED", "READY", "CANCELLED"] as const) {
      const job = await prisma.jobOrder.create({ data: { customerId: anaId, sectorId, status, source: "EMAIL" } });
      const res = await request(app.getHttpServer()).post(`/app/jobs/${job.number}/hide`).set("Authorization", `Bearer ${tokens.ana}`);
      expect(res.status).toBe(409);
      expect((await prisma.jobOrder.findUniqueOrThrow({ where: { id: job.id } })).hiddenByCustomerAt).toBeNull();
    }
  });
});
