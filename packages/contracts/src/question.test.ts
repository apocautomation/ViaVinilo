import { describe, expect, it } from "vitest";
import { asksQuestion, hasPendingQuestion } from "./question";

describe("D-174: el cliente hizo una consulta", () => {
  it("D-174: un signo de pregunta en lo que escribió el cliente es una consulta", () => {
    expect(asksQuestion("Te adjunto el archivo. ¿Estará para la tarde?")).toBe(true);
    expect(asksQuestion(null, "sera que estara para la tarde o no se podrá?")).toBe(true);
    expect(asksQuestion("Medida 58 x 100 cm, 2 copias")).toBe(false);
  });

  it("D-174: los links y el mail citado al responder no cuentan", () => {
    expect(asksQuestion("Va por drive: https://drive.google.com/file/d/abc/view?usp=sharing")).toBe(false);
    expect(asksQuestion("Gracias, va corregido.\n\nEl mar, 9 dic 2026 a las 10:12, Via Vinilo escribió:\n> ¿Lo mandás corregido?")).toBe(false);
    expect(asksQuestion("Va corregido.\nDe: Via Vinilo\nAsunto: ¿Lo mandás corregido?")).toBe(false);
  });

  it("D-174: se marca hasta imprimir, con la pregunta en el asunto, el cuerpo o la nota de la app", () => {
    expect(hasPendingQuestion("QUOTED", { body: "¿Estará para la tarde?" })).toBe(true);
    expect(hasPendingQuestion("RECEIVED", { note: "sale hoy?" })).toBe(true);
    expect(hasPendingQuestion("PRINTED", { body: "¿Estará para la tarde?" })).toBe(false);
    expect(hasPendingQuestion("RECEIVED", null)).toBe(false);
  });
});
