import { Prisma, type PrismaClient } from "@prisma/client";
import { BEFORE_QUOTE_STATUSES, checkFile, detectVariant, fileNamesText, measuresOf, readImageInfo, readPdfPageSize, wrongFormatCheck, type CheckMeasure, type FileCheck } from "@viavinilo/contracts";
import type { FileStorage } from "./storage";

/**
 * Control automático del archivo (D-047, D-065). Revisa cada pedido en "Archivo recibido" que todavía
 * no se controló (los nuevos, por mail o por la app, y los que recibieron un archivo corregido).
 * - Siempre guarda el resultado en el pedido: el tablero lo muestra como sugerencia.
 * - Si el archivo está claramente mal y el control automático está prendido, el pedido pasa solo a
 *   "Archivo con error" con el motivo. Arranca apagado; lo prende el dueño (I-24).
 */
export const FILE_CHECK_SETTING_KEY = "auto-file-error";

/** Desde cuándo está prendido el paso automático, o null si está apagado. */
async function autoSince(prisma: PrismaClient): Promise<Date | null> {
  const row = await prisma.appSetting.findUnique({ where: { key: FILE_CHECK_SETTING_KEY } });
  const v = row?.value as { enabled?: unknown; since?: unknown } | null;
  if (v?.enabled !== true) return null;
  return typeof v.since === "string" ? new Date(v.since) : (row?.updatedAt ?? null);
}

const IMAGE = /\.(png|jpe?g)$/i;
const PDF = /\.pdf$/i;


/** Cuántos mails se juntaron con el pedido después del primero (D-191). */
function mergedMails(specs: Prisma.JsonValue): number {
  const ids = specs && typeof specs === "object" && !Array.isArray(specs) ? specs.groupedMailIds : null;
  return Array.isArray(ids) ? ids.length : 0;
}

const isPair = (m: CheckMeasure) => !!m.widthCm && !!m.heightCm;

/** D-199: si el mail no trae una medida clara, vale la del nombre del archivo («… 0,58x0,52 dorado.png»). */
function measuresWithFileNames(job: { requestedSpecs: Prisma.JsonValue; description: string | null; measure: string | null }, names: string): CheckMeasure[] {
  const written = measuresOf(job.requestedSpecs, job.description, job.measure);
  if (written.some(isPair)) return written;
  const named = measuresOf({ note: names }, null);
  return named.some(isPair) ? named : written;
}

type VariantRef = { id: string; code: string; name: string };

export async function processFileChecks(
  prisma: PrismaClient,
  storage: Pick<FileStorage, "getHead">,
  opts: { limit?: number } = {},
): Promise<{ checked: number; errors: number }> {
  const jobs = await prisma.jobOrder.findMany({
    // D-168: también si el operador ya lo descargó antes de que corriera el control.
    where: { status: { in: [...BEFORE_QUOTE_STATUSES] }, deletedAt: null, fileCheck: { equals: Prisma.DbNull } },
    orderBy: { createdAt: "asc" },
    take: opts.limit ?? 20,
    include: { sector: { select: { code: true, name: true } }, // Mismo orden que damagedFiles (D-173), al revés: el que se controla es el que se reemplaza.
    files: { where: { deletedAt: null, purgedAt: null }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] } },
  });
  if (!jobs.length) return { checked: 0, errors: 0 };
  const since = await autoSince(prisma);
  let errors = 0;
  // D-199: las opciones de cada tablero, para leer el efecto del nombre del archivo; se buscan una vez por tanda.
  const variantsBySector = new Map<string, Promise<VariantRef[]>>();
  const variantsOf = (sectorId: string) => {
    if (!variantsBySector.has(sectorId)) variantsBySector.set(sectorId, prisma.sectorVariant.findMany({ where: { sectorId, active: true }, select: { id: true, code: true, name: true } }));
    return variantsBySector.get(sectorId)!;
  };

  for (const job of jobs) {
    // D-191: con varios mails juntos no se sabe qué medida va con qué archivo: lo revisa el equipo y el
    // pedido nunca pasa solo a "Archivo con error".
    const merged = mergedMails(job.requestedSpecs);
    const names = fileNamesText(job.files.map((f) => f.filename));
    // D-199: en DTF el archivo tiene que ser PNG; si no trae ninguno, no hace falta mirar nada más.
    const wrongFormat = merged ? null : wrongFormatCheck(job.sector, job.files.map((f) => f.filename));
    // Se controla el archivo más nuevo que se pueda leer: primero una imagen, si no un PDF.
    const file = merged ? undefined : wrongFormat ? job.files[0] : (job.files.find((f) => IMAGE.test(f.filename)) ?? job.files.find((f) => PDF.test(f.filename)));
    let check: FileCheck;
    if (merged) {
      check = { verdict: "unknown", detail: `Se juntaron ${merged + 1} mails del cliente en este pedido: revisá cada archivo con su medida.` };
    } else if (wrongFormat) {
      check = wrongFormat;
    } else if (!file) {
      const noFile = job.linksNote ?? (job.externalLinks.length && !job.linksFetchedAt ? "El archivo llegó por un link: se está bajando." : "El pedido no tiene archivos guardados.");
      check = job.files.length
        ? { verdict: "unknown", detail: "El archivo no es PNG, JPG ni PDF: no se puede controlar solo." }
        : { verdict: "unknown", detail: noFile };
    } else {
      const head = await storage.getHead(file.storageKey, 2 * 1024 * 1024).catch(() => null);
      const isPdf = PDF.test(file.filename);
      check = checkFile({
        sectorCode: job.sector.code,
        sectorName: job.sector.name,
        filename: file.filename,
        image: head && !isPdf ? readImageInfo(head) : null,
        pdf: head && isPdf ? readPdfPageSize(head) : null,
        measures: measuresWithFileNames(job, names),
      });
    }
    // D-077: si un link no se pudo bajar, el operador lo tiene que ver aunque el pedido tenga otro archivo.
    if (job.linksNote) check = { ...check, linkNote: job.linksNote };
    // Paso automático: solo si está prendido, el caso es claro y el archivo llegó después de prenderlo.
    const autoError = check.verdict === "error" && since !== null && file !== undefined && file.createdAt >= since;
    const reason = autoError ? await prisma.fileErrorReason.findUnique({ where: { code: check.reasonCode ?? "LOW_RESOLUTION" } }) : null;
    // D-199: el efecto que el mail no dijo y el nombre del archivo sí («… efecto dorado.png»).
    const variantId = job.variantId || !names ? null : detectVariant(names, await variantsOf(job.sectorId));
    // D-141: el resultado y el paso se guardan juntos, así el aviso al cliente nunca ve uno sin el otro.
    await prisma.$transaction(async (tx) => {
      await tx.jobOrder.update({ where: { id: job.id }, data: { fileCheck: check as unknown as Prisma.InputJsonValue, ...(variantId ? { variantId } : {}) } });
      if (!autoError) return;
      const { count } = await tx.jobOrder.updateMany({ where: { id: job.id, status: job.status }, data: { status: "FILE_ERROR", onHold: false } });
      if (count === 0) return;
      await tx.jobEvent.create({
        data: { jobId: job.id, fromStatus: job.status, toStatus: "FILE_ERROR", reasonId: reason?.id ?? null, note: `Control automático: ${check.detail}` },
      });
      errors++;
    });
  }
  return { checked: jobs.length, errors };
}
