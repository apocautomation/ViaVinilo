import { parseAmount } from "./format";
import { z } from "zod";
import { BEFORE_QUOTE_STATUSES, GROUPABLE_STATUSES, isIntake, jobStatusSchema, type JobStatus } from "./job-status";

/**
 * Reglas de cambio de estado de una orden (actualización §2.4, D-013, R-JOB-2, R-JOB-3).
 * Las usan la API (para validar) y el tablero (para mostrar solo los botones posibles).
 *
 * - Los pasos de la secuencia del sector son obligatorios: solo se avanza al siguiente.
 * - "Seña recibida" solo aplica a órdenes con seña; si no, se pasa de Cotizado al paso siguiente.
 * - "Archivo con error" se puede marcar mientras el trabajo no está impreso, y vuelve a "Archivo recibido".
 * - Se puede cancelar mientras no esté entregado.
 * - "Alta pendiente" no se mueve desde el tablero: se libera al aprobar el alta (D-014).
 */
export interface TransitionContext {
  /** Secuencia del sector (SectorStage), en orden. */
  sequence: readonly JobStatus[];
  status: JobStatus;
  depositRequired: boolean;
}

export interface AllowedTransitions {
  /** El paso siguiente de la secuencia (el botón grande). */
  next: JobStatus | null;
  /** Otras salidas posibles: error, volver de error, cancelar. */
  other: JobStatus[];
}

const TERMINAL: JobStatus[] = ["DELIVERED", "CANCELLED"];

/** Entregado o cancelado: el pedido ya no se mueve ni se corrige. */
export const isClosedStatus = (status: JobStatus) => TERMINAL.includes(status);
/**
 * Desde el primero de estos pasos el trabajo ya está impreso y no se puede marcar error de archivo.
 * D-152: Sublimación no tiene "Impreso"; ahí el corte es "listo para retirar".
 */
const PRINTED_OR_LATER: readonly JobStatus[] = ["PRINTED", "CALENDERING", "READY", "DELIVERED"];

function nextInSequence(ctx: TransitionContext): JobStatus | null {
  const steps = ctx.sequence.filter((s) => s !== "DEPOSIT_RECEIVED" || ctx.depositRequired);
  const i = steps.indexOf(ctx.status);
  if (i === -1) return null;
  return steps[i + 1] ?? null;
}

export function allowedTransitions(ctx: TransitionContext): AllowedTransitions {
  const { status, sequence } = ctx;
  if (TERMINAL.includes(status) || status === "PENDING_SIGNUP") {
    return { next: null, other: status === "PENDING_SIGNUP" ? ["CANCELLED"] : [] };
  }
  if (status === "FILE_ERROR") return { next: "RECEIVED", other: ["CANCELLED"] };

  const other: JobStatus[] = [];
  const pos = sequence.indexOf(status);
  const errorLimit = sequence.findIndex((s) => PRINTED_OR_LATER.includes(s));
  if (pos !== -1 && (errorLimit === -1 || pos < errorLimit)) other.push("FILE_ERROR");
  other.push("CANCELLED");
  return { next: nextInSequence(ctx), other };
}

/**
 * D-160: el paso al que vuelve un pedido que alguien avanzó por error. Uno por vez, dentro de la
 * secuencia del tablero. "Seña recibida" cuenta solo si el pedido pide seña y está paga: si no, no pasó
 * por ahí, o no podría volver a avanzar. Null en el primer paso y fuera de la secuencia (error de archivo, alta pendiente, cancelado).
 */
export function previousStep(ctx: TransitionContext & { depositPaid: boolean }): JobStatus | null {
  const steps = ctx.sequence.filter((s) => s !== "DEPOSIT_RECEIVED" || (ctx.depositRequired && ctx.depositPaid));
  const i = steps.indexOf(ctx.status);
  return i > 0 ? steps[i - 1]! : null;
}

/**
 * A dónde lleva "Imprimir sin seña" (R-JOB-3): el paso que sigue a la seña en ese tablero (D-152).
 * Null si el pedido no está esperando la seña.
 */
export function skipDepositTarget(ctx: TransitionContext): JobStatus | null {
  if (!ctx.depositRequired || allowedTransitions(ctx).next !== "DEPOSIT_RECEIVED") return null;
  return nextInSequence({ ...ctx, depositRequired: false });
}

/**
 * D-164: lo que mueve la sucursal, cuando el taller ya terminó: de "Impreso" a "listo para retirar" y de
 * ahí a "Entregado". Los pares se buscan en la secuencia de cada tablero: en Sublimación no hay "Impreso"
 * (D-152), así que ahí "listo para retirar" lo marca el taller; en Calandrado lo marca quien calandra.
 * D-194: también cotiza, desde el paso que va antes de "Cotizado" en cada tablero ("Archivo preparado" en
 * DTF, "Archivo recibido" donde no hay preparación).
 */
const BRANCH_MOVES: ReadonlyArray<readonly [JobStatus, JobStatus]> = [
  ...BEFORE_QUOTE_STATUSES.map((s) => [s, "QUOTED"] as const),
  ["PRINTED", "READY"],
  ["READY", "DELIVERED"],
];

const isBranchMove = (from: JobStatus, to: JobStatus) => BRANCH_MOVES.some(([f, t]) => f === from && t === to);

export const BRANCH_MOVE_ONLY = "La sucursal solo cotiza, marca los pedidos impresos como listos para retirar y los entrega";

/** Quién mueve el pedido: el personal del taller y atención, o la sucursal (D-133, D-164, D-194). */
export type JobActor = "staff" | "branch";

/**
 * Los botones de un pedido para quien lo mira: avanzar, otras salidas, volver un paso y saltear la seña.
 * La API valida con esto mismo, así el tablero y el servidor no se separan. La sucursal solo tiene sus pasos (D-164, D-194).
 */
export function jobActions(ctx: TransitionContext & { depositPaid: boolean }, actor: JobActor) {
  const { next, other } = allowedTransitions(ctx);
  const previous = previousStep(ctx);
  if (actor === "staff") return { next, other, previous, skipDepositTo: skipDepositTarget(ctx) };
  return {
    next: next && isBranchMove(ctx.status, next) ? next : null,
    other: [] as JobStatus[],
    previous: previous && isBranchMove(previous, ctx.status) ? previous : null,
    skipDepositTo: null,
  };
}

/**
 * D-165: un pedido se pasa a otro tablero solo antes de cotizar, porque el precio, la seña y la máquina
 * son de cada tablero. Lo hace el taller o atención; la sucursal no. D-168: descargado y preparado
 * también son antes de cotizar.
 */
export const canChangeBoard = (status: JobStatus, actor: JobActor) => actor === "staff" && isIntake(status);

/**
 * D-194: un pedido por mail, sin urgencia (sumarle metros pasaría por encima del cupo, D-151) y sin cotizar
 * se junta a mano con otros del cliente (D-198: varios de una vez). Lo hace el taller, atención y también la sucursal (D-197). La API arma
 * la búsqueda de los otros pedidos con estas mismas condiciones (`groupTargetsWhere`).
 */
export const canGroup = (job: { source: string; urgent: boolean; status: JobStatus }) =>
  job.source === "EMAIL" && !job.urgent && GROUPABLE_STATUSES.includes(job.status);

export type TransitionCheck =
  | { ok: true; skipsDeposit: boolean }
  | { ok: false; reason: string };

/**
 * ¿Se puede pasar a `to`? `force` solo lo usa el dueño para saltear la seña (R-JOB-3); queda auditado.
 */
export function checkTransition(ctx: TransitionContext, to: JobStatus, force = false): TransitionCheck {
  const allowed = allowedTransitions(ctx);
  if (allowed.next === to || allowed.other.includes(to)) return { ok: true, skipsDeposit: false };

  // R-JOB-3: el dueño puede imprimir sin la seña registrada.
  if (force && skipDepositTarget(ctx) === to) return { ok: true, skipsDeposit: true };

  if (ctx.depositRequired && allowed.next === "DEPOSIT_RECEIVED" && to !== "DEPOSIT_RECEIVED") {
    return { ok: false, reason: "Primero hay que registrar la seña" };
  }
  if (ctx.status === "PENDING_SIGNUP") {
    return { ok: false, reason: "La orden espera que un asesor apruebe el alta del cliente" };
  }
  if (TERMINAL.includes(ctx.status)) return { ok: false, reason: "La orden ya está cerrada" };
  if (to === "FILE_ERROR") return { ok: false, reason: "El trabajo ya está impreso: no se puede marcar error de archivo" };
  return {
    ok: false,
    reason: allowed.next
      ? "Los pasos no se pueden saltear: falta completar el paso anterior"
      : "Ese cambio de estado no está permitido",
  };
}

/** Pesos con 2 decimales. D-055: se escribe "18.500,50"; se guarda "18500.50". */
const amountSchema = z
  .union([z.string(), z.number()])
  .transform((v) => parseAmount(v) ?? "")
  .refine((v) => v !== "" && Number(v) > 0, "Ingresá un precio válido");

/** D-161: precio corregido después de cotizar. */
export const priceSchema = z.object({ amount: amountSchema });

/** Pedido de cambio de estado desde el tablero. Los datos extra dependen del estado destino. */
export const transitionSchema = z
  .object({
    to: jobStatusSchema,
    /** "Archivo con error": un motivo de la lista o el motivo escrito en la nota (D-170). */
    reasonId: z.string().min(1).optional(),
    /** Obligatoria para cancelar. */
    note: z.string().trim().max(500).optional(),
    /** Obligatorio para "Cotizado" si la orden no tiene precio (R-JOB-2). Pesos con 2 decimales. */
    quotedAmount: amountSchema.optional(),
    /**
     * Seña que se le pide al cliente al cotizar (D-079). Un monto: el pedido espera esa seña.
     * Vacío, 0 o null: el pedido no lleva seña. Sin el campo: queda como estaba.
     */
    depositAmount: z
      .union([z.string(), z.number(), z.null()])
      .transform((v) => (v === null || v === "" ? null : (parseAmount(v) ?? "")))
      .refine((v) => v !== "", "Ingresá una seña válida")
      .optional(),
    estimatedReadyAt: z.coerce.date().optional(),
    /** Solo el dueño: imprimir sin seña (R-JOB-3). */
    force: z.boolean().optional(),
    /** D-196: medida real del trabajo, al cotizar. Vacía o sin el campo: queda la que estaba. */
    measure: z
      .string()
      .trim()
      .max(80)
      .transform((v) => v || undefined)
      .optional(),
  })
  .superRefine((v, ctx) => {
    if (v.to === "FILE_ERROR" && !v.reasonId && !v.note) ctx.addIssue({ code: "custom", path: ["reasonId"], message: "Elegí el motivo del error o escribilo" });
    if (v.to === "CANCELLED" && !v.note) ctx.addIssue({ code: "custom", path: ["note"], message: "Indicá por qué se cancela" });
  });
export type TransitionInput = z.input<typeof transitionSchema>;
