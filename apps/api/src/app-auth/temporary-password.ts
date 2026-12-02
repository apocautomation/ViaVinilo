import { randomInt } from "node:crypto";

/** Sin letras ni números que se confunden al leerlos (l, 1, o, 0). */
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

/** D-137: la clave temporal del mail de aprobación sirve para entrar durante estos días. */
export const TEMPORARY_PASSWORD_DAYS = 7;

/** D-137: clave temporal del mail de aprobación, fácil de copiar: "k7mp-3tqa-9wxe". */
export function temporaryPassword(): string {
  const group = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  return [group(), group(), group()].join("-");
}

/** Venció si pasaron más de 7 días desde que se mandó. */
export function temporaryPasswordExpired(setAt: Date | null, now = new Date()): boolean {
  return !setAt || now.getTime() - setAt.getTime() > TEMPORARY_PASSWORD_DAYS * 24 * 60 * 60_000;
}
