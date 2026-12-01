/**
 * El cliente manda un comprobante de pago (D-126): lo dice el texto ("te mando el comprobante", "ya
 * transferí", "cancelé el saldo") o el nombre del archivo ("comprobante.jpg", "transferencia.pdf",
 * "mercadopago…"). Solo marca la conversación con "Comprobante recibido": la seña la registra una persona.
 */
const RECEIPT_TEXT =
  /(?<!\p{L})(comprobantes?|transfer[ií]|transferimos|transferencia|deposit[eé]|depositamos|pagu[eé]|pagamos|abon[eé]|cancel[eé] (el|la) (saldo|se[ñn]a|resto|total)|(la )?se[ñn]a (paga|pagada|abonada))(?!\p{L})/iu;
const RECEIPT_FILE = /(comprobante|transferencia|transf|recibo|pago|mercado ?pago|mercadopago|mp[-_ ]|ticket)/i;

export function looksLikeReceipt(input: { text: string | null; files?: readonly string[] }): boolean {
  return RECEIPT_TEXT.test(input.text ?? "") || (input.files ?? []).some((f) => RECEIPT_FILE.test(f));
}

/**
 * D-132: un pedido con un comprobante para revisar. El chat del cliente está marcado "Comprobante
 * recibido" (`receiptAt`) y el pedido tiene algo por cobrar: la seña pendiente o, si no pide seña o ya la
 * pagó, el saldo al estar terminado. Devuelve cuándo llegó el comprobante, o null.
 */
export function receiptToCheck(
  job: { status: string; quotedAmount: unknown; depositRequired: boolean; depositPaidAt: unknown },
  receiptAt: Date | string | null | undefined,
): string | null {
  if (!receiptAt || job.quotedAmount === null || job.quotedAmount === undefined) return null;
  if (job.status === "DELIVERED" || job.status === "CANCELLED") return null;
  const depositDue = job.depositRequired && !job.depositPaidAt;
  if (!depositDue && job.status !== "READY") return null;
  return typeof receiptAt === "string" ? receiptAt : receiptAt.toISOString();
}
