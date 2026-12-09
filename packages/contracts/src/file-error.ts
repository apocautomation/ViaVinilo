/**
 * D-166: por qué un pedido está en "Archivo con error". Casi siempre es un problema del archivo y se le
 * pide al cliente que lo mande corregido; con un motivo "en espera" (esperar la tela del cliente) no
 * hay nada que corregir. Lo usan el aviso, el bot, la app del cliente y la tarjeta del tablero.
 */
export type FileErrorState = { kind: "file"; detail: string | null } | { kind: "hold"; reason: string };

const AUTO_CHECK_PREFIX = /^Control automático: /;

export function fileErrorState(job: {
  status: string;
  onHold: boolean;
  /** El último evento de paso a "Archivo con error", o undefined si no hay. */
  lastError: { note: string | null; reason: { label: string } | null } | undefined;
}): FileErrorState | null {
  if (job.status !== "FILE_ERROR") return null;
  const label = job.lastError?.reason?.label ?? null;
  if (job.onHold && label) return { kind: "hold", reason: label };
  const detail = [label, job.lastError?.note?.replace(AUTO_CHECK_PREFIX, "")]
    .filter(Boolean)
    .join(". ")
    .replace(/[.\s]+$/, "");
  return { kind: "file", detail: detail || null };
}

/**
 * D-065, D-166: un archivo nuevo del cliente es el corregido solo si el pedido espera eso. Un pedido en
 * espera (la tela del cliente) no sale de ahí porque el cliente mande otro trabajo.
 */
export const awaitsCorrectedFile = (job: { status: string; onHold: boolean }): boolean =>
  job.status === "FILE_ERROR" && !job.onHold;
