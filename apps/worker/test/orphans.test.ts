import { existsSync, mkdtempSync, rmSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { OrphanGuardError, purgeOrphanFiles } from "../src/orphans";
import { LocalDiskStorage } from "../src/storage";
import { startTestDb } from "./test-db";

let prisma: PrismaClient;
let stopDb: () => Promise<void>;
const dir = mkdtempSync(join(tmpdir(), "vv-orphans-"));
const storage = new LocalDiskStorage(dir);
const HOUR = 60 * 60 * 1000;
const now = new Date("2026-12-31T12:00:00Z");

/** Guarda un archivo con fecha de modificación `hoursAgo` horas antes de `now`. */
async function file(key: string, hoursAgo: number) {
  await storage.put(key, Buffer.from("12345"));
  const t = new Date(now.getTime() - hoursAgo * HOUR);
  utimesSync(join(dir, key), t, t);
}

beforeAll(async () => {
  const db = await startTestDb();
  stopDb = db.stop;
  prisma = new PrismaClient({ datasources: { db: { url: db.url } } });
});
afterAll(async () => {
  await prisma?.$disconnect();
  await stopDb?.();
  rmSync(dir, { recursive: true, force: true });
});

describe("archivos huérfanos (D-163)", () => {
  it("D-163: con la base sin archivos registrados no borra nada", async () => {
    await file("links/sin-base/1-a.zip", 100);
    await expect(purgeOrphanFiles(prisma, storage, { now, force: true })).rejects.toThrow(OrphanGuardError);
    expect(existsSync(join(dir, "links/sin-base/1-a.zip"))).toBe(true);
    rmSync(join(dir, "links/sin-base"), { recursive: true });
  });

  it("D-163: borra los archivos que no usa ningún pedido, mensaje ni mail; respeta los recientes y deja registro", async () => {
    const sector = await prisma.sector.create({ data: { code: "DTF", name: "DTF" } });
    const customer = await prisma.customer.create({ data: { status: "ACTIVE", firstName: "Ana" } });
    const conversation = await prisma.conversation.create({ data: { customerId: customer.id } });

    await file("mail/dtf/pedido/1-a.pdf", 100);
    await file("app/cliente/chat/comprobante.pdf", 100);
    await file("conversations/c1/respuesta.pdf", 100);
    await file("links/borrado/1-grande.zip", 100);
    await file("mail/dtf/reset/1-b.pdf", 48);
    await file("links/bajando/1-nuevo.zip", 2);
    // Fuera de las carpetas de archivos: no se toca aunque nada lo use.
    await file("dist/main.js", 100);

    await prisma.jobOrder.create({
      data: {
        customerId: customer.id,
        sectorId: sector.id,
        status: "RECEIVED",
        source: "EMAIL",
        files: { create: { filename: "a.pdf", storageKey: "mail/dtf/pedido/1-a.pdf", sizeBytes: BigInt(5), mime: "application/pdf", checksum: "x" } },
      },
    });
    await prisma.message.create({
      data: { conversationId: conversation.id, direction: "IN", channel: "APP", body: "comprobante", attachments: [{ name: "comprobante.pdf", key: "app/cliente/chat/comprobante.pdf" }, "viejo-sin-clave.pdf"] },
    });
    await prisma.outboundEmail.create({
      data: { to: "cliente@example.test", subject: "Archivo", text: "Te mando el archivo", kind: "reply", attachments: [{ name: "respuesta.pdf", key: "conversations/c1/respuesta.pdf" }] },
    });

    const dry = await purgeOrphanFiles(prisma, storage, { now, dryRun: true });
    expect(dry.keys.sort()).toEqual(["links/borrado/1-grande.zip", "mail/dtf/reset/1-b.pdf"]);
    expect(existsSync(join(dir, "links/borrado/1-grande.zip"))).toBe(true);

    // 10 de 30 bytes es más del 20 %: sin --force se frena.
    await expect(purgeOrphanFiles(prisma, storage, { now })).rejects.toThrow(OrphanGuardError);
    expect(existsSync(join(dir, "links/borrado/1-grande.zip"))).toBe(true);

    expect(await purgeOrphanFiles(prisma, storage, { now, force: true })).toMatchObject({ files: 2, bytes: 10, failed: 0 });
    expect(existsSync(join(dir, "links/borrado/1-grande.zip"))).toBe(false);
    expect(existsSync(join(dir, "mail/dtf/reset/1-b.pdf"))).toBe(false);
    for (const kept of ["dist/main.js", "mail/dtf/pedido/1-a.pdf", "app/cliente/chat/comprobante.pdf", "conversations/c1/respuesta.pdf", "links/bajando/1-nuevo.zip"]) {
      expect(existsSync(join(dir, kept))).toBe(true);
    }
    expect((await prisma.auditLog.findFirstOrThrow({ where: { action: "orphans_purged" } })).after).toMatchObject({ files: 2, bytes: 10, keys: expect.arrayContaining(["links/borrado/1-grande.zip", "mail/dtf/reset/1-b.pdf"]) });
    // Otra corrida no encuentra nada ni deja otro registro.
    expect(await purgeOrphanFiles(prisma, storage, { now })).toMatchObject({ files: 0, bytes: 0 });
    expect(await prisma.auditLog.count({ where: { action: "orphans_purged" } })).toBe(1);
  });
});
