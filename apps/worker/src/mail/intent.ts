import { ownText } from "@viavinilo/contracts";

/**
 * Qué quiere el cliente con un mail (D-111), mirando solo lo que escribió él: en una respuesta, el texto
 * citado y el asunto son del mail anterior ("Re: PEDIDO CANCELADO" era un mail del taller pidiéndole el
 * archivo corregido, y el cliente contestaba "te lo vuelvo a enviar").
 */

/** "Re:", "RE:", "RV:", "Fwd:", "Reenviar:"… */
export const isReplySubject = (subject: string | null | undefined) => !!subject && /^\s*(re|rv|fw|fwd|reenv\w*)\s*:/i.test(subject);

/**
 * Pide cancelar o anular un pedido. "Cancelar" también es pagar ("cancelo el saldo al retirar"): eso no
 * cuenta. "Cancelado" tampoco: describe, no pide.
 */
const CANCEL = /\b(cancel(ar|en|enlo|enla|enlos|alo|ala|ame|amos|á|a)|anul(ar|en|enlo|alo|á|a)|dar de baja|elimin(ar|en|enlo|alo|á|a)\s+(el|ese|este|mi|los|esos|estos|mis)\s+pedidos?)\b/i;
const PAYMENT = /\bcancel\w*\s+(el|la|lo)?\s*(saldo|deuda|total|resto|monto|importe|pago|factura|cuenta)\b/i;

/** D-195: el pie de un boletín ("cancelá tu suscripción", "darte de baja de esta lista") no pide cancelar un pedido. */
const SUBSCRIPTION =
  /suscrip|subscri|newsletter|bolet[ií]n|de esta lista|recibir (m[aá]s )?(estos|nuestros) (correos|mails|e-?mails)/i;

export function asksToCancel(mail: { subject: string | null; text: string }): boolean {
  const lines = `${isReplySubject(mail.subject) ? "" : (mail.subject ?? "")}\n${ownText(mail.text)}`.split(
    "\n",
  );
  const words = lines.filter((line) => !SUBSCRIPTION.test(line)).join("\n");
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

const plain = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "");

export function asksUrgency(mail: { subject: string | null; text: string }): boolean {
  const words = plain(`${isReplySubject(mail.subject) ? "" : (mail.subject ?? "")}\n${ownText(mail.text)}`);
  return URGENCY_SERVICE.test(words) && !NOT_URGENCY_SERVICE.test(words);
}

/**
 * D-180: dice que lo necesita urgente, en el mail o en el nombre de un archivo ("…_urgencia.png"), sin
 * pedir el servicio. Casi todos lo dicen y no todos quieren pagar el 30%: no se marca urgente, se le
 * pregunta. "Sin urgencia" o "no es urgente" no cuentan.
 */
const MENTIONS_URGENCY = /\burgen(?:cia|te)s?\b/i;
const NOT_URGENT = /\b(?:sin|no(?:\s+(?:es|hay|tiene|corre))?)\s+urgen(?:cia|te)\b/i;
const filenameWords = (filename: string) => filename.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[_\-.]+/g, " ");

export function mentionsUrgency(mail: { subject: string | null; text: string; files: readonly { filename: string }[] }): boolean {
  const said = (s: string) => MENTIONS_URGENCY.test(s) && !NOT_URGENT.test(s);
  const words = plain(`${isReplySubject(mail.subject) ? "" : (mail.subject ?? "")}\n${ownText(mail.text)}`);
  return said(words) || mail.files.some((f) => said(plain(filenameWords(f.filename))));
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
