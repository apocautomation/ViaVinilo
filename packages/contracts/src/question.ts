import { UNPRINTED_STATUSES, type JobStatus } from "./job-status";

/**
 * D-174: el cliente hizo una consulta en el mensaje del pedido ("¿estará para la tarde?"). La tarjeta lo
 * marca con un "?" para leerlo a tiempo. Se miran solo sus palabras: ni los links (llevan "?" en la
 * dirección) ni el mail anterior que se cita al responder.
 */
const URL = /\bhttps?:\/\/\S+|\bwww\.\S+/gi;

/** La tarjeta del pedido marca la consulta del cliente: está antes de imprimir y su mensaje pregunta algo. */
export function hasPendingQuestion(status: JobStatus, specs: unknown): boolean {
  if (!UNPRINTED_STATUSES.includes(status)) return false;
  const s = (specs ?? {}) as { subject?: unknown; body?: unknown; note?: unknown };
  const text = (v: unknown) => (typeof v === "string" ? v : null);
  return asksQuestion(text(s.subject), text(s.body), text(s.note));
}

export function asksQuestion(...texts: (string | null | undefined)[]): boolean {
  return texts.some((text) => {
    if (!text) return false;
    return /[?¿]/.test(ownText(text).replace(URL, ""));
  });
}

/** Corta donde empieza lo citado: "> …", "El jue, … escribió:", "On … wrote:", "-----Mensaje original-----", "De: …". */
export function ownText(text: string): string {
  const cuts = [
    /\n[ \t]*>/,
    /\n[^\n]*\bEl [^\n]{0,200}(\n[^\n]{0,200})?escribi[oó]:/,
    /\n[^\n]*\bOn [^\n]{0,200}(\n[^\n]{0,200})?wrote:/,
    /\n[ \t]*-{2,}[ \t]*(mensaje original|original message|forwarded message|mensaje reenviado)/i,
    /\n[ \t]*\*?(De|From):\*?[ \t]/,
  ];
  const src = `\n${text}`;
  let end = src.length;
  for (const re of cuts) {
    const m = re.exec(src);
    if (m && m.index < end) end = m.index;
  }
  return src.slice(1, Math.max(0, end)).trim();
}
