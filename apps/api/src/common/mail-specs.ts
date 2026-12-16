import type { Prisma } from "@prisma/client";

/**
 * Lectura de `JobOrder.requestedSpecs`: lo que el worker guardó del mail (asunto, texto, medidas…). Es JSON
 * libre, así que cada campo se lee con su tipo y, si no está, vacío.
 */
export const specsObject = (value: Prisma.JsonValue): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? value : {};
export const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
export const textOf = (value: unknown) => (typeof value === "string" ? value : "");

export const mailSubject = (specs: Prisma.JsonValue) => textOf(specsObject(specs).subject) || null;
/** Asunto y texto del mail, para buscar datos del cliente (D-195). */
export const mailText = (specs: Prisma.JsonValue) => {
  const s = specsObject(specs);
  return `${textOf(s.subject)}\n${textOf(s.body)}`.trim();
};
