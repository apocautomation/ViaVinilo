import { asksToCancel } from "../mail/intent";
import { jobNumberIn } from "./flows";
import type { BotJob } from "./prompt";

/** "Cambiar la medida", "modificar el pedido", "editar el VV-51". "Cambiar de sucursal" no. */
const EDIT = /\b(cambi\w*|modific\w*|edit\w*)\b[^.?!\n]{0,25}\b(pedido|medida|cantidad|copias|vv)/i;
const closed = (j: BotJob) => j.status === "Entregado" || j.status === "Cancelado";

/** El pedido del que habla: el que nombra o, si no nombra ninguno, el único en curso. */
function targetOf(text: string, jobs: BotJob[]): BotJob | undefined {
  const asked = jobNumberIn(text);
  if (asked !== null) return jobs.find((j) => Number(j.label.replace(/\D/g, "")) === asked);
  const active = jobs.filter((j) => !closed(j));
  return active.length === 1 ? active[0] : undefined;
}

/**
 * Respuesta fija cuando el cliente pide cancelar por el chat (D-119). El bot no cancela: si todavía se
 * puede, le explica cómo hacerlo en la app (ahí confirma); si no, le dice por qué y a quién recurrir.
 * Si no queda claro de qué pedido habla, devuelve null y lo ve una persona (D-057).
 */
export function cancelAnswer(text: string, jobs: BotJob[]): string | null {
  // Como en el mail (D-111): "cancelo el saldo" es pagar y "cancelado" describe; ninguno pide cancelar.
  if (!asksToCancel({ subject: null, text })) return null;
  const target = targetOf(text, jobs);
  if (!target || target.cancelBlocked === undefined) return null;
  if (target.status === "Cancelado") return `El pedido ${target.label} ya está cancelado.`;
  if (target.cancelBlocked) return `${target.label}: ${target.cancelBlocked}`;
  return `El pedido ${target.label} lo podés cancelar vos desde la app: entrá a Pedidos, abrí el ${target.label} y tocá "Cancelar este pedido". Ahí te pide que lo confirmes.`;
}

/**
 * Respuesta fija cuando el cliente quiere cambiar su pedido (D-120): si todavía se puede, cómo hacerlo en
 * la app. Si ya está en producción o no se sabe cuál, devuelve null y lo ve una persona (D-057).
 */
export function editAnswer(text: string, jobs: BotJob[]): string | null {
  if (!EDIT.test(text)) return null;
  const target = targetOf(text, jobs);
  if (!target || target.cancelBlocked !== null || closed(target)) return null;
  return `El pedido ${target.label} lo podés modificar vos desde la app: entrá a Pedidos, abrí el ${target.label} y tocá "Modificar este pedido". Ahí cambiás la medida, las copias, la opción de impresión o el archivo.`;
}
