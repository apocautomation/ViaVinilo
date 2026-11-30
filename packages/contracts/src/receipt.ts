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
