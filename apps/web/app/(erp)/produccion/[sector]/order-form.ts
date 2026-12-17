import { parseAmount, parseSaltaDateTime, type JobStatus, type TransitionInput } from "@viavinilo/contracts";
import type { PanelMode } from "./board-rules";

/** Lo que pide el formulario del panel del pedido al confirmar (D-079). */
export type FormIntent =
  | { kind: "none" }
  | { kind: "invalid"; message: string }
  | { kind: "move"; body: TransitionInput }
  | { kind: "delete"; reason: string }
  | { kind: "board"; sector: string }
  | { kind: "group"; from: string[] };

/** Lee un campo del formulario ya recortado; vacío si no está. `all` lee los valores de un campo que se repite (casillas tildadas). */
export type FieldReader = ((name: string) => string) & { all: (name: string) => string[] };

/** Fecha estimada en hora de Salta; undefined si no se escribió, null si está mal escrita. */
function readEta(text: FieldReader): string | null | undefined {
  const date = text("etaDate");
  return date ? parseSaltaDateTime(date, text("etaTime")) : undefined;
}

function depositTooHigh(amount: string, deposit: string): boolean {
  const price = parseAmount(amount);
  return !!deposit && !!price && Number(parseAmount(deposit) ?? 0) > Number(price);
}

function quoteIntent(text: FieldReader): FormIntent {
  const eta = readEta(text);
  if (eta === null)
    return {
      kind: "invalid",
      message: "Escribí la fecha como día/mes/año (por ejemplo 24/11/2026) y la hora en 24 h (18:00).",
    };
  const deposit = text("deposit");
  if (depositTooHigh(text("amount"), deposit))
    return { kind: "invalid", message: "La seña no puede ser mayor que el precio." };
  return {
    kind: "move",
    body: {
      to: "QUOTED",
      quotedAmount: text("amount"),
      depositAmount: deposit || null,
      ...(eta ? { estimatedReadyAt: eta } : {}),
      // D-196: vacía, queda la medida que tenía.
      ...(text("measure") ? { measure: text("measure") } : {}),
    },
  };
}

const optionalNote = (text: FieldReader) => text("note") || undefined;

const INTENTS: Record<PanelMode, (text: FieldReader, skipDepositTo: JobStatus | null) => FormIntent> = {
  quote: quoteIntent,
  error: (text) =>
    text("reason") || text("note")
      ? { kind: "move", body: { to: "FILE_ERROR", reasonId: text("reason") || undefined, note: optionalNote(text) } }
      : { kind: "invalid", message: "Elegí el motivo del error o escribilo." },
  cancel: (text) => ({ kind: "move", body: { to: "CANCELLED", note: text("note") } }),
  // Imprimir sin seña saltea "Seña recibida" y va al paso que le sigue en ese tablero (D-152).
  force: (text, skipDepositTo) =>
    skipDepositTo ? { kind: "move", body: { to: skipDepositTo, force: true, note: optionalNote(text) } } : { kind: "none" },
  // D-088: al eliminar no queda pedido que mostrar.
  delete: (text) => ({ kind: "delete", reason: text("note") }),
  // D-165: el pedido llegó al mail de otro tablero.
  board: (text) => (text("board") ? { kind: "board", sector: text("board") } : { kind: "invalid", message: "Elegí a qué tablero va." }),
  // D-198: los pedidos tildados se suman a este, que es el que queda.
  group: (text) => {
    const from = text.all("from");
    return from.length ? { kind: "group", from } : { kind: "invalid", message: "Tildá los pedidos que se juntan con este." };
  },
  view: () => ({ kind: "none" }),
};

/** D-198: el botón y el título de juntar, en singular si hay un solo pedido para juntar. */
export const groupLabel = (job: { groupTargets: unknown[] }) => (job.groupTargets.length > 1 ? "Juntar con otros pedidos" : "Juntar con otro pedido");

/** Texto del botón que confirma cada modo; el resto dice "Confirmar". */
export const SUBMIT_LABELS: Partial<Record<PanelMode, string>> = {
  delete: "Eliminar el pedido",
  board: "Pasar el pedido",
  group: "Juntar los pedidos",
};

/** Traduce el formulario de cada modo al pedido a la API. `skipDepositTo`: a dónde lleva imprimir sin seña. */
export function formIntent(mode: PanelMode, text: FieldReader, skipDepositTo: JobStatus | null): FormIntent {
  return INTENTS[mode](text, skipDepositTo);
}
