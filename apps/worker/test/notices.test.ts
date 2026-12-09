import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { NOTICES_SETTING_KEY } from "../src/bot/reply";
import { FILE_CHECK_NOTICES_KEY, noticeText } from "@viavinilo/contracts";
import { processNotices } from "../src/notices";
import { startTestDb } from "./test-db";

let prisma: PrismaClient;
let stopDb: () => Promise<void>;
let customerId: string;
let sectorId: string;

beforeAll(async () => {
  const db = await startTestDb();
  stopDb = db.stop;
  prisma = new PrismaClient({ datasources: { db: { url: db.url } } });
  sectorId = (await prisma.sector.create({ data: { code: "CALANDRADO", name: "Calandrado", inboxEmail: "calandra@viavinilo.test" } })).id;
  customerId = (
    await prisma.customer.create({
      data: { status: "ACTIVE", firstName: "Ana", lastName: "Gómez", emails: { create: { email: "ana@cliente.test", isPrimary: true } } },
    })
  ).id;
});
beforeEach(async () => {
  await prisma.outboundEmail.deleteMany();
  await prisma.message.deleteMany();
  await prisma.jobEvent.deleteMany();
  await prisma.jobOrder.deleteMany();
  await prisma.appSetting.deleteMany();
});
afterAll(async () => {
  await prisma?.$disconnect();
  await stopDb?.();
});

const jobWith = (status: "QUOTED" | "READY", extra: object = {}) =>
  prisma.jobOrder.create({
    data: {
      customerId,
      sectorId,
      status,
      source: "EMAIL",
      description: "Tela tropical",
      quotedAmount: "84500",
      depositRequired: true,
      ...extra,
      events: { create: { toStatus: status } },
    },
  });

describe("avisos de estado al cliente (D-060)", () => {
  it("D-060: arrancan apagados: no se avisa nada", async () => {
    await jobWith("READY");
    expect(await processNotices(prisma, { quietMs: 0 })).toEqual({ sent: 0 });
    expect(await prisma.message.count()).toBe(0);
  });

  it("D-060: prendidos, avisa por el chat y por mail una sola vez, y no manda lo que pasó antes de prenderlos", async () => {
    const old = await jobWith("READY");
    await prisma.jobEvent.updateMany({ where: { jobId: old.id }, data: { createdAt: new Date(Date.now() - 3600_000) } });
    await prisma.appSetting.create({ data: { key: NOTICES_SETTING_KEY, value: { enabled: true, since: new Date(Date.now() - 60_000).toISOString() } } });
    await jobWith("READY");

    expect(await processNotices(prisma, { quietMs: 0 })).toEqual({ sent: 1 });
    expect(await processNotices(prisma, { quietMs: 0 })).toEqual({ sent: 0 });

    const msg = await prisma.message.findFirstOrThrow();
    expect(msg).toMatchObject({ direction: "OUT", channel: "APP", subject: "Aviso automático" });
    expect(msg.body).toMatch(/listo para retirar en Planta Av\. Chile, Av\. Chile 1822/);
    const mail = await prisma.outboundEmail.findFirstOrThrow();
    expect(mail).toMatchObject({ to: "ana@cliente.test", kind: "status-notice" });
    expect(mail.subject).toMatch(/^Via Vinilo · Tu pedido está listo para retirar · VV-/);
    expect((await prisma.conversation.findFirstOrThrow()).customerUnread).toBe(1);
  });

  it("D-060: si el cliente no quiere mails, solo le llega por el chat", async () => {
    await prisma.customer.update({ where: { id: customerId }, data: { notificationPrefs: { push: true, email: false } } });
    await prisma.appSetting.create({ data: { key: NOTICES_SETTING_KEY, value: { enabled: true, since: new Date(Date.now() - 60_000).toISOString() } } });
    await jobWith("QUOTED");
    expect(await processNotices(prisma, { quietMs: 0 })).toEqual({ sent: 1 });
    expect(await prisma.outboundEmail.count()).toBe(0);
    await prisma.customer.update({ where: { id: customerId }, data: { notificationPrefs: { push: true, email: true } } });
  });

  it("D-060: la cotización dice el precio, la seña y cómo pagarla según el sector", () => {
    const q = noticeText(
      "QUOTED",
      { number: 12, description: "Tela", sector: { code: "CALANDRADO", name: "Calandrado" }, quotedAmount: "84500", depositRequired: true, depositAmount: null },
      { firstName: "Ana" },
    );
    expect(q.text).toMatch(/cotizado: \$\s?84\.500,00/);
    expect(q.text).toMatch(/seña del 50%/);
    expect(q.text).toMatch(/Banco Macro/);
    const dtf = noticeText(
      "QUOTED",
      { number: 13, description: null, sector: { code: "DTF", name: "DTF" }, quotedAmount: "1000", depositRequired: false, depositAmount: null },
      { firstName: null },
    );
    expect(dtf.text).toMatch(/Ya entra a producción/);
    expect(noticeText("READY", { number: 13, description: null, sector: { code: "DTF", name: "DTF" }, quotedAmount: null, depositRequired: false, depositAmount: null }, { firstName: null }).text).toMatch(/San Juan 714/);
  });

  it("D-091: el aviso de error ofrece el chat de la app, no deja doble punto y recorta la descripción larga", () => {
    const job = { number: 15, description: "58 x 100 cm · 1 copia · remeras para el evento del sábado en la plaza, con el logo nuevo", sector: { code: "DTF", name: "DTF Textil" }, quotedAmount: null, depositRequired: false, depositAmount: null };
    const { text } = noticeText("FILE_ERROR", job, { firstName: "Ana", fileError: { kind: "file", detail: "Resolución baja. Va a salir pixelado." } });
    expect(text).toContain("por el chat de la app");
    expect(text).not.toContain("..");
    expect(text).toContain("pixelado. Mandalo");
    expect(text).toMatch(/\(58 x 100 cm · 1 copia · remeras para el evento del sábado[^)]*…\)/);
    expect(text.length).toBeLessThan(330);
  });

  it("D-083: el aviso de 'listo para retirar' nombra la sucursal que eligió el cliente, no la del servicio", () => {
    const job = { number: 14, description: null, sector: { code: "DTF", name: "DTF Textil" }, quotedAmount: null, depositRequired: false, depositAmount: null };
    expect(noticeText("READY", { ...job, pickupBranch: "chile" }, { firstName: null }).text).toMatch(/Av\. Chile 1822/);
    expect(noticeText("READY", { ...job, pickupBranch: null }, { firstName: null }).text).toMatch(/San Juan 714/);
    const lona = { ...job, sector: { code: "GRAN_FORMATO", name: "Gran Formato" } };
    expect(noticeText("READY", { ...lona, pickupBranch: "san-juan" }, { firstName: null }).text).toMatch(/San Juan 714/);
  });
});

describe("D-172: aviso cuando el taller marca el archivo con error", () => {
  const markedOn = (channel: "app" | "mail" | "both" = "both") =>
    prisma.appSetting.create({
      data: {
        key: FILE_CHECK_NOTICES_KEY,
        value: { ok: null, review: null, error: null, marked: new Date(Date.now() - 60_000).toISOString(), channels: { ok: "app", review: "app", error: "app", marked: channel } },
      },
    });
  const markError = async (userId: string | null, note: string) => {
    const job = await prisma.jobOrder.create({ data: { customerId, sectorId, status: "FILE_ERROR", source: "EMAIL", description: "Tela tropical" } });
    await prisma.jobEvent.create({ data: { jobId: job.id, fromStatus: "RECEIVED", toStatus: "FILE_ERROR", userId, note } });
    return job;
  };

  it("D-172: prendido, le llega el motivo por mail aunque los avisos de estado estén apagados", async () => {
    await markedOn();
    const user = await prisma.user.create({ data: { email: `taller-${Date.now()}@viavinilo.test`, name: "Taller" } });
    await markError(user.id, "La medida del archivo no coincide con la pedida");
    expect(await processNotices(prisma, { quietMs: 0 })).toEqual({ sent: 1 });
    const mail = await prisma.outboundEmail.findFirstOrThrow();
    expect(mail.subject).toMatch(/Hay que corregir el archivo · VV-/);
    expect(mail.text).toContain("tiene un problema: La medida del archivo no coincide con la pedida");
  });

  it("D-172: el paso automático del control no lo dispara: ese lo cuenta el mensaje del control", async () => {
    await markedOn();
    await markError(null, "Control automático: da 66 dpi");
    expect(await processNotices(prisma, { quietMs: 0 })).toEqual({ sent: 0 });
  });
});
