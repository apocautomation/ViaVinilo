/**
 * Qué quiere el cliente con un mail (D-111), mirando solo lo que escribió él: en una respuesta, el texto
 * citado y el asunto son del mail anterior ("Re: PEDIDO CANCELADO" era un mail del taller pidiéndole el
 * archivo corregido, y el cliente contestaba "te lo vuelvo a enviar").
 */

/** "Re:", "RE:", "RV:", "Fwd:", "Reenviar:"… */
export const isReplySubject = (subject: string | null | undefined) => !!subject && /^\s*(re|rv|fw|fwd|reenv\w*)\s*:/i.test(subject);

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

/**
 * Pide cancelar o anular un pedido. "Cancelar" también es pagar ("cancelo el saldo al retirar"): eso no
 * cuenta. "Cancelado" tampoco: describe, no pide.
 */
const CANCEL = /\b(cancel(ar|en|enlo|enla|enlos|alo|ala|ame|amos|á|a)|anul(ar|en|enlo|alo|á|a)|dar de baja|elimin(ar|en|enlo|alo|á|a)\s+(el|ese|este|mi|los|esos|estos|mis)\s+pedidos?)\b/i;
const PAYMENT = /\bcancel\w*\s+(el|la|lo)?\s*(saldo|deuda|total|resto|monto|importe|pago|factura|cuenta)\b/i;

export function asksToCancel(mail: { subject: string | null; text: string }): boolean {
  const words = `${isReplySubject(mail.subject) ? "" : (mail.subject ?? "")}\n${ownText(mail.text)}`;
  return CANCEL.test(words) && !PAYMENT.test(words);
}

/**
 * D-131: habla de un archivo que mandó o que adjunta ("el archivo que mandé", "te paso el diseño",
 * "va adjunto", "la carpeta .rar"). Si el mail no trae ninguno, se le olvidó o lo mandó por otro lado:
 * lo tiene que ver una persona. Se prueba sin tildes.
 */
const MENTIONS_FILE =
  /\b(archivos?|disenos?|logos?|imagen(es)?|carpeta)\b.{0,30}\b(mand|envi|pas[eo]|adjunt)\w*|\b(mande|mando|envie|envio|pase|paso|adjunto|adjunta|adjuntos?)\b.{0,25}\b(archivos?|disenos?|carpeta|logos?|imagen(es)?)\b|\bva adjunt\w*|\.(rar|zip|pdf|png|jpe?g|tiff?|cdr|ai|psd|eps)\b/i;

export function mentionsFile(mail: { subject: string | null; text: string }): boolean {
  const words = `${isReplySubject(mail.subject) ? "" : (mail.subject ?? "")}\n${ownText(mail.text)}`;
  return MENTIONS_FILE.test(words.normalize("NFD").replace(/\p{Diacritic}/gu, ""));
}

/**
 * D-151 (corrige D-150): pide el servicio de urgencia (+30%, D-148) por mail.
 * Un "urgente" suelto o "es urgente" no cuenta: solo cuando pide explícitamente el servicio
 * de urgencia o acepta el recargo del 30%. Se prueba sin tildes, ignorando citas y "Re:".
 */
const URGENCY_SERVICE =
  /\b(?:servicio\s+(?:de\s+)?urgen(?:cia|te)\b|(?:con|pago|pagar|pagando|acepto|abono)\s+(?:el\s+)?30\s*%|30\s*%\s*(?:mas|de\s+(?:recargo|urgencia))\b|recargo\s+(?:del\s+)?30\s*%)|\+\s*30\s*%/i;
const NOT_URGENCY_SERVICE =
  /\b(no\s+(?:quiero|voy\s+a|puedo|necesito|hace\s+falta|corresponde|es|pago|pague|pagamos|acepto)?\s*(?:pagar\s+|abonar\s+|pedir\s+|usar\s+)?(?:el\s+|con\s+)?|sin\s+(?:el\s+|pagar\s+)?)(servicio\s+(de\s+)?urgen(cia|te)|(?:el\s+)?30\s*%|recargo\s+(del\s+)?30\s*%|\+\s*30\s*%)/i;

export function asksUrgency(mail: { subject: string | null; text: string }): boolean {
  const words = `${isReplySubject(mail.subject) ? "" : (mail.subject ?? "")}\n${ownText(mail.text)}`
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
  return URGENCY_SERVICE.test(words) && !NOT_URGENCY_SERVICE.test(words);
}

/** Saludos y cierres sueltos: no sirven como descripción. */
const FILLER = /^(hola|buenas?|buen d[ií]a|buenas (tardes|noches)|estimad[oa]s?|gracias|muchas gracias|saludos|ok|dale)[\s,.!¡]*$/i;
const meaningful = (line: string) => /\p{L}[^\p{L}]*\p{L}[^\p{L}]*\p{L}/u.test(line) && !/^([<_*-]|https?:)/i.test(line) && !FILLER.test(line);
const PREFIX = /^\s*((re|rv|fw|fwd|reenv\w*)\s*:\s*)+/i;

/**
 * Descripción del pedido que crea un mail (D-111). En un reenvío ("Fwd:") el asunto es el del pedido
 * original: va sin el prefijo. En una respuesta ("Re:") el asunto es el del mail anterior, que puede ser
 * del taller ("PEDIDO CANCELADO"): adelante va lo que escribió el cliente y el asunto queda como
 * referencia, "Te lo vuelvo a enviar. (en respuesta a «PEDIDO CANCELADO»)". Si el cliente solo saludó o
 * mandó un link, queda el asunto.
 */
export function jobDescription(subject: string | null, text: string): string | null {
  if (!subject || !isReplySubject(subject)) return subject;
  const clean = subject.replace(PREFIX, "").trim() || null;
  if (!/^\s*(re|rv)\s*:/i.test(subject)) return clean;
  const line = ownText(text)
    .split("\n")
    .map((l) => l.trim())
    .find(meaningful);
  if (!line) return clean;
  return clean ? `${line.slice(0, 80)} (en respuesta a «${clean}»)` : line.slice(0, 120);
}
