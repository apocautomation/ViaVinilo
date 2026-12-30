import { Prisma, type PrismaClient } from "@prisma/client";
import { BEFORE_QUOTE_STATUSES, checkFile, detectVariant, measuresForFile, readImageInfo, readPdfPageSize, withoutExtension, wrongFormatCheck, wrongMailboxCheck, type FileCheck } from "@viavinilo/contracts";
import type { FileStorage } from "./storage";

/**
 * Control automático del archivo (D-047, D-065). Revisa cada pedido en "Archivo recibido" que todavía
 * no se controló (los nuevos, por mail o por la app, y los que recibieron un archivo corregido).
 * - Siempre guarda el resultado en el pedido: el tablero lo muestra como sugerencia.
 * - Si el archivo está claramente mal y el control automático está prendido, el pedido pasa solo a
 *   "Archivo con error" con el motivo. Arranca apagado; lo prende el dueño (I-24).
 * - D-199: si el pedido no tiene opción de impresión y el nombre del archivo la dice («… dorado.png»), la
 *   carga. Va acá porque es el único paso por el que pasan los archivos del mail, de la app y de los links.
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


/** Lo que guardó la lectura del mail, para leerlo por campo. */
const specsObject = (specs: Prisma.JsonValue): Prisma.JsonObject => (specs && typeof specs === "object" && !Array.isArray(specs) ? specs : {});

/** Cuántos mails se juntaron con el pedido después del primero (D-191). */
function mergedMails(specs: Prisma.JsonValue): number {
  const ids = specsObject(specs).groupedMailIds;
  return Array.isArray(ids) ? ids.length : 0;
}

/**
 * D-204: el mail que entró a DTF Textil y dice UV. Se marca una sola vez: si el pedido ya salió de "Archivo con
 * error" (lo sacó el equipo o el cliente contestó), el asunto sigue diciendo UV y volvería siempre al mismo lugar.
 */
async function wrongMailbox(prisma: PrismaClient, job: JobToCheck): Promise<FileCheck | null> {
  if (job.sector.code !== "DTF") return null;
  const uv = await prisma.sector.findUnique({ where: { code: "DTF_UV" }, select: { inboxEmail: true } });
  const specs = specsObject(job.requestedSpecs);
  const text = (v: unknown) => (typeof v === "string" ? v : null);
  const check = wrongMailboxCheck({
    sectorCode: job.sector.code,
    inboxSector: text(specs.inboxSector),
    uvInbox: uv?.inboxEmail ?? null,
    subject: text(specs.subject),
    body: text(specs.body),
    filenames: job.files.map((f) => f.filename),
  });
  if (!check || (await prisma.jobEvent.count({ where: { jobId: job.id, fromStatus: "FILE_ERROR" } }))) return null;
  return check;
}

/** D-199: una persona del equipo ya sacó el pedido de "Archivo con error". */
async function teamTookOutOfError(prisma: PrismaClient, jobId: string): Promise<boolean> {
  return (await prisma.jobEvent.count({ where: { jobId, fromStatus: "FILE_ERROR", userId: { not: null } } })) > 0;
}

/**
 * D-199: el efecto de DTF Textil que el mail no dijo y el nombre del archivo sí («… efecto dorado.png»), por el
 * nombre de la opción y no por el código. Con varios mails juntos, no: los archivos son de pedidos distintos.
 */
async function effectFromFileNames(prisma: PrismaClient, job: JobToCheck): Promise<string | null> {
  if (job.variantId || job.sector.code !== "DTF" || !job.files.length || mergedMails(job.requestedSpecs)) return null;
  const names = job.files.map((f) => withoutExtension(f.filename).replace(/[-_]+/g, " ")).join("\n");
  const variants = await prisma.sectorVariant.findMany({ where: { sectorId: job.sectorId, active: true }, select: { id: true, code: true, name: true } });
  return detectVariant(names, variants, { byCode: false });
}

type JobToCheck = Prisma.JobOrderGetPayload<{ include: { sector: { select: { code: true; name: true } }; files: true } }>;

/** Qué dio el control y de qué archivo (el que habilita el paso automático, si llegó después de prenderlo). */
async function decideCheck(prisma: PrismaClient, job: JobToCheck, storage: Pick<FileStorage, "getHead">): Promise<{ check: FileCheck; file?: JobToCheck["files"][number] }> {
  // D-191: con varios mails juntos no se sabe qué medida va con qué archivo: lo revisa el equipo y el
  // pedido nunca pasa solo a "Archivo con error".
  const merged = mergedMails(job.requestedSpecs);
  if (merged) return { check: { verdict: "unknown", detail: `Se juntaron ${merged + 1} mails del cliente en este pedido: revisá cada archivo con su medida.` } };
  // D-204: un mail a DTF Textil que dice UV va a error antes que cualquier otro control del archivo.
  const mailbox = await wrongMailbox(prisma, job);
  if (mailbox) return { check: mailbox, file: job.files[0] };
  const linkPending = job.externalLinks.length > 0 && !job.linksFetchedAt;
  // D-199: en DTF el archivo tiene que ser PNG. Si un link se está bajando o no se pudo bajar, el PNG puede
  // estar ahí: no se opina.
  const wrongFormat = linkPending || job.linksNote ? null : wrongFormatCheck({ sectorCode: job.sector.code, sectorName: job.sector.name, filenames: job.files.map((f) => f.filename) });
  if (wrongFormat) return { check: wrongFormat, file: job.files[0] };
  // Se controla el archivo más nuevo que se pueda leer: primero una imagen, si no un PDF.
  const file = job.files.find((f) => IMAGE.test(f.filename)) ?? job.files.find((f) => PDF.test(f.filename));
  if (!file) {
    if (job.files.length) return { check: { verdict: "unknown", detail: "El archivo no es PNG, JPG ni PDF: no se puede controlar solo." } };
    return { check: { verdict: "unknown", detail: job.linksNote ?? (linkPending ? "El archivo llegó por un link: se está bajando." : "El pedido no tiene archivos guardados.") } };
  }
  const head = await storage.getHead(file.storageKey, 2 * 1024 * 1024).catch(() => null);
  const isPdf = PDF.test(file.filename);
  const check = checkFile({
    sectorCode: job.sector.code,
    sectorName: job.sector.name,
    filename: file.filename,
    image: head && !isPdf ? readImageInfo(head) : null,
    pdf: head && isPdf ? readPdfPageSize(head) : null,
    measures: measuresForFile(job.requestedSpecs, job.description, job.measure, file.filename),
  });
  return { check, file };
}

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

  for (const job of jobs) {
    const decided = await decideCheck(prisma, job, storage);
    // D-077: si un link no se pudo bajar, el operador lo tiene que ver aunque el pedido tenga otro archivo.
    const check: FileCheck = job.linksNote ? { ...decided.check, linkNote: job.linksNote } : decided.check;
    const { file } = decided;
    // Paso automático: solo si está prendido, el caso es claro y el archivo llegó después de prenderlo. D-199:
    // si el equipo ya sacó el pedido de "Archivo con error" (el cliente lo quiere igual), el formato no lo vuelve a mandar.
    const autoError =
      check.verdict === "error" && since !== null && file !== undefined && file.createdAt >= since && !(check.reasonCode === "WRONG_FORMAT" && (await teamTookOutOfError(prisma, job.id)));
    const reason = autoError && check.reasonCode ? await prisma.fileErrorReason.findUnique({ where: { code: check.reasonCode } }) : null;
    const variantId = await effectFromFileNames(prisma, job);
    // D-141: el resultado y el paso se guardan juntos, así el aviso al cliente nunca ve uno sin el otro.
    await prisma.$transaction(async (tx) => {
      await tx.jobOrder.update({ where: { id: job.id }, data: { fileCheck: check as unknown as Prisma.InputJsonValue } });
      // Si alguien eligió la opción mientras tanto, no se pisa.
      if (variantId) await tx.jobOrder.updateMany({ where: { id: job.id, variantId: null }, data: { variantId } });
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
