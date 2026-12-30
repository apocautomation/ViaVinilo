import type { FileCheck } from "./file-check";
import { measuresOf } from "./measures";

/**
 * D-166: por qué un pedido está en "Archivo con error". Casi siempre es un problema del archivo y se le
 * pide al cliente que lo mande corregido; con un motivo "en espera" (esperar la tela del cliente) no
 * hay nada que corregir. Lo usan el aviso, el bot, la app del cliente y la tarjeta del tablero.
 */
export type FileErrorState = { kind: "file"; detail: string | null; wrongMailbox?: true } | { kind: "hold"; reason: string };

/** D-204: el código del motivo «Casilla equivocada»: el archivo puede estar bien, hay que saber de qué servicio es. */
export const WRONG_MAILBOX = "WRONG_MAILBOX";

const AUTO_CHECK_PREFIX = /^Control automático: /;

export function fileErrorState(job: {
  status: string;
  onHold: boolean;
  /** El último evento de paso a "Archivo con error", o undefined si no hay. */
  lastError: { note: string | null; reason: { code?: string; label: string } | null } | undefined;
}): FileErrorState | null {
  if (job.status !== "FILE_ERROR") return null;
  const label = job.lastError?.reason?.label ?? null;
  if (job.onHold && label) return { kind: "hold", reason: label };
  const detail = [label, job.lastError?.note?.replace(AUTO_CHECK_PREFIX, "")]
    .filter(Boolean)
    .join(". ")
    .replace(/[.\s]+$/, "");
  return { kind: "file", detail: detail || null, ...(job.lastError?.reason?.code === WRONG_MAILBOX ? { wrongMailbox: true } : {}) };
}

/**
 * D-065, D-166: un archivo nuevo del cliente es el corregido solo si el pedido espera eso. Un pedido en
 * espera (la tela del cliente) no sale de ahí porque el cliente mande otro trabajo.
 */
export const awaitsCorrectedFile = (job: { status: string; onHold: boolean }): boolean =>
  job.status === "FILE_ERROR" && !job.onHold;

/**
 * D-173: qué archivo reemplaza el corregido. Si el pedido tenía uno solo, ese. Con varios, el que marcó
 * el control automático; si no se sabe cuál era, quedan todos y el nuevo se suma.
 */
export function damagedFiles<F extends { id: string; filename: string }>(files: readonly F[], fileCheck: Pick<FileCheck, "verdict" | "file"> | null): F[] {
  if (files.length === 1) return [...files];
  if (!fileCheck?.file || fileCheck.verdict === "ok") return [];
  // Varios con el mismo nombre ("image.png" desde el celular): solo el último, que es el que se controló.
  const same = files.filter((f) => f.filename === fileCheck.file);
  return same.slice(-1);
}

/**
 * Lo justo de la base para reemplazar el archivo dañado. Es la única consulta en contracts: la usan la
 * API (archivo por la app) y el worker (por mail), que no comparten otro paquete.
 */
export interface JobFilesDb {
  jobOrder: { findUniqueOrThrow(args: { where: { id: string }; select: { fileCheck: true } }): PromiseLike<{ fileCheck: unknown }> };
  jobFile: {
    findMany(args: { where: { jobId: string; deletedAt: null }; select: { id: true; filename: true }; orderBy: ({ createdAt: "asc" } | { id: "asc" })[] }): PromiseLike<{ id: string; filename: string }[]>;
    updateMany(args: { where: { id: { in: string[] } }; data: { deletedAt: Date } }): PromiseLike<unknown>;
  };
}

/** D-173: el archivo dañado deja de verse en el pedido (queda borrado, no se pierde). Devuelve cuáles. */
export async function replaceDamagedFiles(db: JobFilesDb, jobId: string): Promise<{ id: string; filename: string }[]> {
  const { fileCheck } = await db.jobOrder.findUniqueOrThrow({ where: { id: jobId }, select: { fileCheck: true } });
  const files = await db.jobFile.findMany({ where: { jobId, deletedAt: null }, select: { id: true, filename: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
  // fileCheck lo escribe solo el control automático (D-065), con la forma de FileCheck.
  const damaged = damagedFiles(files, fileCheck as Pick<FileCheck, "verdict" | "file"> | null);
  if (damaged.length) await db.jobFile.updateMany({ where: { id: { in: damaged.map((f) => f.id) } }, data: { deletedAt: new Date() } });
  return damaged;
}

/** Lo que queda en el historial cuando llega el archivo corregido (D-065, D-173). */
export function correctedFileNote(channel: "por mail" | "por la app", replaced: readonly { filename: string }[]): string {
  const base = `El cliente mandó el archivo corregido ${channel}`;
  return replaced.length ? `${base}. Reemplaza a: ${replaced.map((f) => f.filename).join(", ")}` : base;
}

type MeasurePair = { widthCm?: number; heightCm?: number };
const MEASURE_TOLERANCE = 0.05;

/**
 * D-171: el archivo que manda el cliente corrige el del pedido con error solo si es para la misma medida.
 * Con otra medida es otro pedido. Si alguno no dice una sola medida, no hay con qué comparar: se toma
 * como el corregido. El archivo puede venir girado.
 */
export function sameMeasure(sent: readonly MeasurePair[], job: readonly MeasurePair[]): boolean {
  const single = (ms: readonly MeasurePair[]) => {
    const pairs = ms.filter((m): m is Required<MeasurePair> => !!m.widthCm && !!m.heightCm);
    return pairs.length === 1 ? pairs[0]! : null;
  };
  const a = single(sent);
  const b = single(job);
  if (!a || !b) return true;
  const near = (x: number, y: number) => Math.abs(x - y) <= Math.max(x, y) * MEASURE_TOLERANCE;
  return (near(a.widthCm, b.widthCm) && near(a.heightCm, b.heightCm)) || (near(a.widthCm, b.heightCm) && near(a.heightCm, b.widthCm));
}

/** D-176: por dónde le llegó al cliente el pedido del archivo corregido. */
export interface AskedFileResult {
  app: boolean;
  mail: boolean;
}

/** El código del motivo «La medida no coincide con lo pedido» (seed-data.ts). */
const SIZE_MISMATCH = "SIZE_MISMATCH";

/** El último paso a "Archivo con error" de un pedido, con su motivo: se pide junto con el pedido. */
export const LAST_ERROR_SELECT = {
  where: { toStatus: "FILE_ERROR" },
  orderBy: { createdAt: "desc" },
  take: 1,
  select: { note: true, reason: { select: { code: true, label: true } } },
} as const;
export type LastErrorEvents = readonly { note: string | null; reason: { code: string; label: string } | null }[];

/** Un pedido en "Archivo con error" que puede recibir el corregido, con `events: LAST_ERROR_SELECT`. */
export interface CorrectionCandidate {
  status: string;
  onHold: boolean;
  requestedSpecs: unknown;
  description: string | null;
  measure: string | null;
  events: LastErrorEvents;
}

/**
 * D-065, D-166, D-171: el archivo que manda el cliente es el corregido de este pedido: el pedido espera
 * uno y es para la misma medida. Vale igual para el mail y para la app.
 */
export function isCorrectionFor(job: CorrectionCandidate, sent: readonly MeasurePair[]): boolean {
  if (!awaitsCorrectedFile(job)) return false;
  // El error era justamente la medida: el corregido trae otra.
  return job.events[0]?.reason?.code === SIZE_MISMATCH || sameMeasure(sent, measuresOf(job.requestedSpecs, job.description, job.measure));
}

/** D-065, D-171: con un solo pedido del cliente esperando el corregido, y si es para él, ese; si no, ninguno. */
export function correctionTarget<J extends CorrectionCandidate>(errored: readonly J[], sent: readonly MeasurePair[]): J | null {
  const only = errored.length === 1 ? errored[0]! : null;
  return only && isCorrectionFor(only, sent) ? only : null;
}
