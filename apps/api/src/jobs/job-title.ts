import type { Prisma } from "@prisma/client";

/** D-158: los nombres de archivo del pedido, para nombrarlo cuando llegó por mail sin asunto. */
export const FILE_NAMES = {
  where: { deletedAt: null },
  orderBy: { createdAt: "asc" },
  select: { filename: true },
} satisfies Prisma.JobOrder$filesArgs;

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
