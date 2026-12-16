import type { Prisma } from "@prisma/client";

/** D-158: los nombres de archivo del pedido, para nombrarlo cuando llegó por mail sin asunto. */
export const FILE_NAMES = {
  where: { deletedAt: null },
  orderBy: { createdAt: "asc" },
  select: { filename: true },
} satisfies Prisma.JobOrder$filesArgs;

/** D-193: los archivos de la tarjeta, con la fecha de descarga para pintar el botón. */
export const CARD_FILES = { ...FILE_NAMES, select: { ...FILE_NAMES.select, downloadedAt: true } } satisfies Prisma.JobOrder$filesArgs;

/** D-193: todos los archivos del pedido ya se bajaron alguna vez desde el ERP. */
export const allDownloaded = (files: readonly { downloadedAt: Date | null }[]) => files.length > 0 && files.every((f) => f.downloadedAt !== null);

/** Con más archivos que esto, el nombre termina en "y N más" para no llenar la tarjeta. */
const MAX_NAMES = 3;

/**
 * D-158: el nombre con que se muestra un pedido. Un mail sin asunto deja el pedido sin descripción;
 * entonces se muestra con el nombre de sus archivos, como los ve el cliente en el mail. No se guarda:
 * así no pisa la indicación que llega en otro mail (D-145).
 */
export function jobTitle(job: { description: string | null; files: readonly { filename: string }[] }): string | null {
  if (job.description) return job.description;
  if (!job.files.length) return null;
  const names = job.files.slice(0, MAX_NAMES).map((f) => f.filename).join(", ");
  const rest = job.files.length - MAX_NAMES;
  return rest > 0 ? `${names} y ${rest} más` : names;
}
