import type { Prisma, PrismaClient } from "@prisma/client";
import { FILE_RETENTION_KEY, parseFileRetentionDays } from "@viavinilo/contracts";
import type { FileStorage } from "./storage";

/** Tope de pedidos por corrida. En los días más cargados entran unos 500 archivos: con menos margen, se atrasa. */
const MAX_JOBS_PER_RUN = 5_000;

/**
 * Pedidos que ya no guardan sus archivos (D-206): entregados o cancelados antes de `cutoff`. Un cancelado no
 * guarda la fecha: vale su último cambio, que nunca es anterior a la cancelación.
 */
const expired = (cutoff: Date): Prisma.JobOrderWhereInput => ({
  OR: [
    { status: "DELIVERED", deliveredAt: { lt: cutoff } },
    { status: "CANCELLED", updatedAt: { lt: cutoff } },
  ],
});

/**
 * Retención de archivos (D-206): se borran a los días configurados de entregado o cancelado el pedido. Los
 * demás no se tocan. Se borra el archivo del disco y el registro queda con la fecha de borrado (`purgedAt`);
 * en la auditoría queda cuántos se borraron por pedido.
 */
export async function purgeOldFiles(
  prisma: PrismaClient,
  storage: Pick<FileStorage, "remove">,
  opts: { now?: Date; limit?: number } = {},
): Promise<{ purged: number; jobs: number; failed: number }> {
  const now = opts.now ?? new Date();
  const setting = await prisma.appSetting.findUnique({ where: { key: FILE_RETENTION_KEY } });
  const days = parseFileRetentionDays(setting?.value);
  const where = expired(new Date(now.getTime() - days * 24 * 60 * 60 * 1000));
  const jobs = await prisma.jobOrder.findMany({
    where: { ...where, files: { some: { purgedAt: null } } },
    orderBy: { createdAt: "asc" },
    take: opts.limit ?? MAX_JOBS_PER_RUN,
    select: { id: true, files: { where: { purgedAt: null }, select: { id: true, storageKey: true } } },
  });

  const total = { purged: 0, jobs: 0, failed: 0 };
  for (const job of jobs) {
    // La corrida puede ser larga: si mientras tanto lo volvieron a abrir, sus archivos se necesitan.
    if ((await prisma.jobOrder.count({ where: { id: job.id, ...where } })) === 0) continue;
    const removed: string[] = [];
    for (const f of job.files) {
      try {
        await storage.remove(f.storageKey);
        removed.push(f.id);
      } catch (err) {
        // Si un archivo no se puede borrar, se reintenta en la próxima corrida y se sigue con el resto.
        total.failed++;
        console.error(`[retención] no se pudo borrar ${f.storageKey}:`, err instanceof Error ? err.message : err);
      }
    }
    if (removed.length === 0) continue;
    // Se anota pedido por pedido: si el proceso se corta, lo ya borrado queda en la auditoría.
    await prisma.$transaction([
      prisma.jobFile.updateMany({ where: { id: { in: removed } }, data: { purgedAt: now } }),
      prisma.auditLog.create({
        data: { entity: "JobOrder", entityId: job.id, action: "files_purged", after: { files: removed.length, reason: `Más de ${days} días desde que se entregó o canceló (D-206)` } },
      }),
    ]);
    total.purged += removed.length;
    total.jobs++;
  }
  return total;
}
