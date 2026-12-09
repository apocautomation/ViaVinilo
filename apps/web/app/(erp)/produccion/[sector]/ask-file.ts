import type { AskedFileResult } from "@viavinilo/contracts";

/** D-176: lo que se ve después de pedirle el archivo corregido al cliente. */
export function askedFileText(sent: AskedFileResult): string {
  const by = [sent.app && "la app", sent.mail && "mail"].filter(Boolean).join(" y por ");
  return `Le pedimos el archivo corregido por ${by}, con el motivo del error.`;
}
