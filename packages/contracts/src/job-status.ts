import { z } from "zod";
import type { BaseSectorCode } from "./sectors";

/**
 * Estados de una orden de trabajo. Coincide con el enum `JobStatus` de Prisma.
 * Fuente: actualización 17/11 §2.4, D-013 ("Seña recibida") y D-014 ("Alta pendiente") en docs/DESARROLLO.md.
 */
export const JOB_STATUSES = [
  "PENDING_SIGNUP",
  "RECEIVED",
  "DOWNLOADED",
  "PREPARED",
  "FILE_ERROR",
  "QUOTED",
  "DEPOSIT_RECEIVED",
  "PRINTED",
  "CALENDERING",
  "READY",
  "DELIVERED",
  "CANCELLED",
] as const;

export const jobStatusSchema = z.enum(JOB_STATUSES);
export type JobStatus = z.infer<typeof jobStatusSchema>;

/** Textos que ve el cliente. Nunca "Imprimiendo": el cliente lo lee y sale a buscar el trabajo (actualización §2.4). */
export const JOB_STATUS_LABELS: Record<JobStatus, string> = {
  PENDING_SIGNUP: "Alta pendiente",
  RECEIVED: "Archivo recibido",
  DOWNLOADED: "Archivo descargado",
  PREPARED: "Archivo preparado",
  FILE_ERROR: "Archivo con error",
  QUOTED: "Cotizado",
  DEPOSIT_RECEIVED: "Seña recibida",
  PRINTED: "Impreso",
  CALENDERING: "En proceso de calandra",
  READY: "Terminado, listo para retirar",
  DELIVERED: "Entregado",
  CANCELLED: "Cancelado",
};

/**
 * Estados que no forman parte de la secuencia de un sector: se entra y se sale de ellos por
 * caminos propios (alta aprobada, archivo reenviado, cancelación).
 */
export const OFF_SEQUENCE_STATUSES = [
  "PENDING_SIGNUP",
  "FILE_ERROR",
  "CANCELLED",
] as const satisfies readonly JobStatus[];

/**
 * Pasos que solo aplican a algunas órdenes. DEPOSIT_RECEIVED es obligatorio solo si la orden
 * requiere seña (D-013); para clientes que pagan al retirar se pasa de QUOTED a PRINTED.
 */
export const CONDITIONAL_STATUSES = ["DEPOSIT_RECEIVED"] as const satisfies readonly JobStatus[];

const BASE_SEQUENCE = [
  "RECEIVED",
  "QUOTED",
  "DEPOSIT_RECEIVED",
  "PRINTED",
  "READY",
  "DELIVERED",
] as const satisfies readonly JobStatus[];

/**
 * D-168: en DTF Textil, DTF UV y TPU el archivo se descarga y se prepara (se arma la hoja) antes de
 * cotizar: recién preparado se sabe la medida. Al tocar "Descargar" pasa solo a descargado.
 */
const FILE_PREP_SEQUENCE = [
  "RECEIVED",
  "DOWNLOADED",
  "PREPARED",
  "QUOTED",
  "DEPOSIT_RECEIVED",
  "PRINTED",
  "READY",
  "DELIVERED",
] as const satisfies readonly JobStatus[];

/** D-168: pasos antes de cotizar, sin precio todavía: recibido, descargado y preparado. */
export const BEFORE_QUOTE_STATUSES = FILE_PREP_SEQUENCE.slice(0, FILE_PREP_SEQUENCE.indexOf("QUOTED"));
export const isBeforeQuote = (status: JobStatus): boolean => (BEFORE_QUOTE_STATUSES as readonly JobStatus[]).includes(status);

/**
 * El pedido todavía no entró al taller con precio: antes de cotizar, con el alta pendiente (D-014) o con
 * el archivo con error. Se puede pasar de tablero (D-165) y se le siguen bajando los enlaces.
 */
export const INTAKE_STATUSES: readonly JobStatus[] = ["PENDING_SIGNUP", ...BEFORE_QUOTE_STATUSES, "FILE_ERROR"];
export const isIntake = (status: JobStatus): boolean => INTAKE_STATUSES.includes(status);

/** Pendientes de imprimir: se descarga el archivo para imprimir (D-062) y se juntan por material. */
export const BEFORE_PRINT_STATUSES: readonly JobStatus[] = [...BEFORE_QUOTE_STATUSES, "QUOTED", "DEPOSIT_RECEIVED"];

/**
 * Todavía no se imprimió y el pedido sigue vivo (BEFORE_PRINT más el alta pendiente y el archivo con error): se le suma una indicación del cliente por mail (D-145) y
 * se marca su consulta (D-174).
 */
export const UNPRINTED_STATUSES: readonly JobStatus[] = ["PENDING_SIGNUP", ...BEFORE_PRINT_STATUSES, "FILE_ERROR"];

/**
 * Lo que ve el cliente: el alta pendiente (D-014) y los pasos internos de preparación del archivo
 * (D-168) son, para él, "Archivo recibido".
 */
export type CustomerJobStatus = Exclude<JobStatus, "PENDING_SIGNUP" | "DOWNLOADED" | "PREPARED">;

export function customerStatus(status: JobStatus): CustomerJobStatus {
  switch (status) {
    case "PENDING_SIGNUP":
    case "DOWNLOADED":
    case "PREPARED":
      return "RECEIVED";
    default:
      return status;
  }
}

/**
 * El recorrido que ve el cliente en la app: los pasos del tablero que son suyos. Sin los internos (alta,
 * descargado, preparado), sin el error ni la cancelación (no son pasos), y la seña solo si la pide.
 */
export function customerSteps(sequence: readonly JobStatus[], depositRequired: boolean): CustomerJobStatus[] {
  return sequence.flatMap((s) => {
    const shown = customerStatus(s);
    if (shown !== s || s === "FILE_ERROR" || s === "CANCELLED" || (s === "DEPOSIT_RECEIVED" && !depositRequired)) return [];
    return [shown];
  });
}

const CALENDER_SEQUENCE = [
  "RECEIVED",
  "QUOTED",
  "DEPOSIT_RECEIVED",
  "PRINTED",
  "CALENDERING",
  "READY",
  "DELIVERED",
] as const satisfies readonly JobStatus[];

/** D-152: en Sublimación lo impreso ya está para retirar; no pasa por calandra ni por "Terminado". */
const PRINT_IS_READY_SEQUENCE = [
  "RECEIVED",
  "QUOTED",
  "DEPOSIT_RECEIVED",
  "READY",
  "DELIVERED",
] as const satisfies readonly JobStatus[];

/**
 * Secuencia por defecto de cada sector. Se siembra en `SectorStage` y después es configurable.
 * "En proceso de calandra" solo en Calandrado (actualización §2.4; Sublimación sin calandra desde D-152).
 * TODO(spec): I-11 — confirmar con Verónica las capturas de Runamatic por sector.
 */
export const DEFAULT_SECTOR_SEQUENCES: Record<BaseSectorCode, readonly JobStatus[]> = {
  DTF: FILE_PREP_SEQUENCE,
  DTF_UV: FILE_PREP_SEQUENCE,
  TPU: FILE_PREP_SEQUENCE,
  GRAN_FORMATO: BASE_SEQUENCE,
  LATEX: BASE_SEQUENCE,
  ECOSOLVENTE: BASE_SEQUENCE,
  UV_ROLLO: BASE_SEQUENCE,
  UV_RIGIDOS: BASE_SEQUENCE,
  CORTES: BASE_SEQUENCE,
  CALANDRADO: CALENDER_SEQUENCE,
  SUBLIMACION: PRINT_IS_READY_SEQUENCE,
};

/** Nombre propio de un paso en un tablero (D-152). Sin uno propio, el nombre de siempre. */
const SECTOR_STAGE_LABELS: Partial<Record<string, Partial<Record<JobStatus, string>>>> = {
  SUBLIMACION: { READY: "Impreso, listo para retirar" },
};

export const stageLabel = (sectorCode: string, status: JobStatus): string =>
  SECTOR_STAGE_LABELS[sectorCode]?.[status] ?? JOB_STATUS_LABELS[status];

/** Secuencia de un tablero nuevo (D-064): la común, o con "En proceso de calandra". */
export const sequenceForNewSector = (withCalender: boolean): readonly JobStatus[] => (withCalender ? CALENDER_SEQUENCE : BASE_SEQUENCE);

/** Listado de pedidos del ERP (Ventas → Pedidos). */
export const JOB_LIST_TABS = ["ACTIVE", "READY", "DELIVERED", "ALL"] as const;
export const listJobsSchema = z.object({
  tab: z.enum(JOB_LIST_TABS).default("ACTIVE"),
  sector: z.string().trim().max(40).optional(),
  source: z.enum(["EMAIL", "COUNTER", "API"]).optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(30),
});
export type ListJobsQuery = z.input<typeof listJobsSchema>;
