import { jobNumberIn } from "./flows";
import type { BotJob } from "./prompt";

const CANCEL = /\b(cancel\w*|anul\w*|dar de baja)\b/i;
const closed = (j: BotJob) => j.status === "Entregado" || j.status === "Cancelado";

/**
 * Respuesta fija cuando el cliente pide cancelar por el chat (D-119). El bot no cancela: si todavía se
 * puede, le explica cómo hacerlo en la app (ahí confirma); si no, le dice por qué y a quién recurrir.
 * Si no queda claro de qué pedido habla, devuelve null y lo ve una persona (D-057).
 */
export function cancelAnswer(text: string, jobs: BotJob[]): string | null {
  if (!CANCEL.test(text)) return null;
  const asked = jobNumberIn(text);
  const active = jobs.filter((j) => !closed(j));
  const target = asked !== null ? jobs.find((j) => Number(j.label.replace(/\D/g, "")) === asked) : active.length === 1 ? active[0] : undefined;
  if (!target || target.cancelBlocked === undefined) return null;
  if (target.status === "Cancelado") return `El pedido ${target.label} ya está cancelado.`;
  if (target.cancelBlocked) return `${target.label}: ${target.cancelBlocked}`;
  return `El pedido ${target.label} lo podés cancelar vos desde la app: entrá a Pedidos, abrí el ${target.label} y tocá "Cancelar este pedido". Ahí te pide que lo confirmes.`;
}
