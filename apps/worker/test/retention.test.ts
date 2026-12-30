import { mkdtempSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { FILE_RETENTION_KEY } from "@viavinilo/contracts";
import { purgeOldFiles } from "../src/retention";
import { LocalDiskStorage } from "../src/storage";
import { startTestDb } from "./test-db";

let prisma: PrismaClient;
let stopDb: () => Promise<void>;
const dir = mkdtempSync(join(tmpdir(), "vv-retention-"));
const storage = new LocalDiskStorage(dir);
const DAY = 24 * 60 * 60 * 1000;
const now = new Date("2026-12-31T12:00:00Z");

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

describe("retención de archivos (D-206)", () => {
  type Dates = { deliveredAt?: Date; updatedAt?: Date };
  const daysAgo = (n: number) => new Date(now.getTime() - n * DAY);
  let ids: { sectorId: string; customerId: string };
  const job = async (name: string, status: "DELIVERED" | "READY" | "CANCELLED", dates: Dates = {}) => {
    const key = `mail/dtf/${name}/1-a.pdf`;
    await storage.put(key, Buffer.from("archivo"));
    const j = await prisma.jobOrder.create({
      data: { ...ids, status, source: "EMAIL", ...dates, files: { create: { filename: "a.pdf", storageKey: key, sizeBytes: BigInt(7), mime: "application/pdf", checksum: key } } },
      include: { files: true },
    });
    return { id: j.id, fileId: j.files[0]!.id, onDisk: () => existsSync(join(dir, key)) };
  };
  const purgedAt = async (fileId: string) => (await prisma.jobFile.findUniqueOrThrow({ where: { id: fileId } })).purgedAt;

  beforeAll(async () => {
    const sector = await prisma.sector.create({ data: { code: "DTF", name: "DTF" } });
    const customer = await prisma.customer.create({ data: { status: "ACTIVE", firstName: "Ana" } });
    ids = { sectorId: sector.id, customerId: customer.id };
  });
  beforeEach(async () => {
    await prisma.jobOrder.deleteMany();
    await prisma.appSetting.deleteMany();
  });

  it("D-206: borra los archivos de pedidos entregados o cancelados hace más de 15 días y deja registro", async () => {
    const old = [await job("entregado-viejo", "DELIVERED", { deliveredAt: daysAgo(16) }), await job("cancelado-viejo", "CANCELLED", { updatedAt: daysAgo(16) })];
    const kept = [
      await job("entregado-reciente", "DELIVERED", { deliveredAt: daysAgo(14) }),
      await job("cancelado-reciente", "CANCELLED", { updatedAt: daysAgo(14) }),
      // Listo hace mucho y sin retirar: no se toca.
      await job("sin-retirar", "READY", { updatedAt: daysAgo(90) }),
    ];

    expect(await purgeOldFiles(prisma, storage, { now })).toEqual({ purged: 2, jobs: 2, failed: 0 });
    for (const j of old) {
      expect(j.onDisk()).toBe(false);
      expect(await purgedAt(j.fileId)).toEqual(now);
      expect((await prisma.auditLog.findFirstOrThrow({ where: { entityId: j.id, action: "files_purged" } })).after).toMatchObject({ files: 1 });
    }
    for (const j of kept) {
      expect(j.onDisk()).toBe(true);
      expect(await purgedAt(j.fileId)).toBeNull();
    }
    // Otra corrida no vuelve a borrar nada.
    expect(await purgeOldFiles(prisma, storage, { now })).toEqual({ purged: 0, jobs: 0, failed: 0 });
    // Los ya limpiados no ocupan lugar en el tope de la corrida.
    await job("otro-viejo", "DELIVERED", { deliveredAt: daysAgo(16) });
    expect(await purgeOldFiles(prisma, storage, { now, limit: 1 })).toEqual({ purged: 1, jobs: 1, failed: 0 });
  });

  it("D-206: si el pedido se vuelve a abrir durante la limpieza, sus archivos quedan; si uno no se puede borrar, sigue con el resto", async () => {
    const first = await job("primero", "DELIVERED", { deliveredAt: daysAgo(20) });
    const reopened = await job("reabierto", "CANCELLED", { updatedAt: daysAgo(20) });
    const last = await job("ultimo", "DELIVERED", { deliveredAt: daysAgo(20) });
    const broken = {
      remove: async (key: string) => {
        if (!key.includes("primero")) return storage.remove(key);
        await prisma.jobOrder.update({ where: { id: reopened.id }, data: { status: "RECEIVED" } });
        throw new Error("disco");
      },
    };
    expect(await purgeOldFiles(prisma, broken, { now })).toEqual({ purged: 1, jobs: 1, failed: 1 });
    expect([first.onDisk(), reopened.onDisk(), last.onDisk()]).toEqual([true, true, false]);
    expect(await purgedAt(first.fileId)).toBeNull();
    // A la noche siguiente se reintenta.
    expect(await purgeOldFiles(prisma, storage, { now })).toEqual({ purged: 1, jobs: 1, failed: 0 });
  });

  it("D-206: usa los días que configuró el dueño", async () => {
    await prisma.appSetting.create({ data: { key: FILE_RETENTION_KEY, value: { days: 30 } } });
    const j = await job("veinte-dias", "DELIVERED", { deliveredAt: daysAgo(20) });
    await purgeOldFiles(prisma, storage, { now });
    expect(j.onDisk()).toBe(true);
    await prisma.appSetting.update({ where: { key: FILE_RETENTION_KEY }, data: { value: { days: 7 } } });
    await purgeOldFiles(prisma, storage, { now });
    expect(j.onDisk()).toBe(false);
  });
});
