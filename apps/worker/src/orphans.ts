import { Prisma, type PrismaClient } from "@prisma/client";
import { attachmentsOf } from "@viavinilo/contracts";
import type { FileStorage } from "./storage";

/** Un archivo más nuevo que esto puede estar guardándose recién: su registro todavía no existe. */
export const ORPHAN_GRACE_HOURS = 24;

/** Claves de archivo que usa la base: pedidos, adjuntos del chat y mails por salir o ya enviados. */
async function referencedKeys(prisma: PrismaClient): Promise<Set<string>> {
  const [files, messages, mails] = await Promise.all([
    prisma.jobFile.findMany({ select: { storageKey: true } }),
    prisma.message.findMany({ where: { attachments: { not: Prisma.AnyNull } }, select: { attachments: true } }),
    prisma.outboundEmail.findMany({ where: { attachments: { not: Prisma.AnyNull } }, select: { attachments: true } }),
  ]);
  const keys = new Set(files.map((f) => f.storageKey));
  for (const row of [...messages, ...mails]) {
    for (const a of attachmentsOf(row.attachments)) if (a.key) keys.add(a.key);
  }
  return keys;
}

/** Carpetas donde se guardan archivos (mail, links, app del cliente, chat). Fuera de esto no se toca nada. */
export const STORAGE_PREFIXES = ["mail/", "links/", "app/", "conversations/"] as const;

/** Si la corrida borraría más que esta parte del espacio, se frena: la base puede estar vacía o restaurada. */
export const MAX_PURGE_SHARE = 0.2;

export class OrphanGuardError extends Error {}

/**
 * D-163: borra del disco los archivos que no usa ningún pedido, mensaje ni mail. Quedan, por ejemplo,
 * de pedidos borrados de la base. Los archivos de pedidos eliminados (D-088) o vencidos (D-015) siguen
 * en la base, así que esto no los toca. `dryRun` solo devuelve la lista; `force` pasa el freno del 20 %.
 */
export async function purgeOrphanFiles(
  prisma: PrismaClient,
  storage: Pick<FileStorage, "list" | "remove">,
  opts: { now?: Date; dryRun?: boolean; force?: boolean } = {},
): Promise<{ files: number; bytes: number; failed: number; keys: string[] }> {
  const now = opts.now ?? new Date();
  const cutoff = now.getTime() - ORPHAN_GRACE_HOURS * 60 * 60 * 1000;
  // La lista de la base se lee antes que el disco: un archivo que se registra mientras tanto es reciente y no se toca.
  const referenced = await referencedKeys(prisma);
  if (referenced.size === 0) throw new OrphanGuardError("La base no tiene archivos registrados: no se borra nada");

  const orphans: { key: string; size: number }[] = [];
  let totalBytes = 0;
  for await (const f of storage.list()) {
    if (!STORAGE_PREFIXES.some((p) => f.key.startsWith(p))) continue;
    totalBytes += f.size;
    if (!referenced.has(f.key) && f.modifiedAt.getTime() <= cutoff) orphans.push(f);
  }
  const orphanBytes = orphans.reduce((sum, f) => sum + f.size, 0);
  if (opts.dryRun) return { files: orphans.length, bytes: orphanBytes, failed: 0, keys: orphans.map((f) => f.key) };
  if (!opts.force && orphanBytes > MAX_PURGE_SHARE * totalBytes) {
    throw new OrphanGuardError(`Se borraría ${Math.round((orphanBytes / totalBytes) * 100)} % del espacio: se frena. Revisar con --dry-run y correr a mano con --force.`);
  }

  const removed: string[] = [];
  let bytes = 0;
  let failed = 0;
  try {
    for (const f of orphans) {
      try {
        await storage.remove(f.key);
        removed.push(f.key);
        bytes += f.size;
      } catch (err) {
        // Se sigue con el resto; el que falló se reintenta la próxima noche.
        failed++;
        console.error(`[huérfanos] no se pudo borrar ${f.key}:`, err instanceof Error ? err.message : err);
      }
    }
  } finally {
    if (removed.length > 0) {
      await prisma.auditLog.create({
        data: { entity: "Storage", entityId: "orphans", action: "orphans_purged", after: { files: removed.length, bytes, failed, keys: removed, reason: "Archivos sin pedido, mensaje ni mail (D-163)" } },
      });
    }
  }
  return { files: removed.length, bytes, failed, keys: removed };
}
