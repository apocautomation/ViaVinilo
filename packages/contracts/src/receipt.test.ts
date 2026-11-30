import { describe, expect, it } from "vitest";
import { looksLikeReceipt } from "./receipt";

describe("comprobante de pago recibido (D-126)", () => {
  it("D-126: lo reconoce por lo que escribe el cliente", () => {
    for (const text of ["Te mando el comprobante", "ya transferí la seña", "Hola, cancelé el saldo", "deposité recién", "la seña pagada, gracias"]) {
      expect(looksLikeReceipt({ text })).toBe(true);
    }
  });

  it("D-126: o por el nombre del archivo", () => {
    expect(looksLikeReceipt({ text: "", files: ["Comprobante_123.jpg"] })).toBe(true);
    expect(looksLikeReceipt({ text: null, files: ["mercadopago-2026-11-30.png"] })).toBe(true);
    expect(looksLikeReceipt({ text: "va el archivo", files: ["transferencia.pdf"] })).toBe(true);
  });

  it("D-126: un trabajo o una pregunta común no son un comprobante", () => {
    expect(looksLikeReceipt({ text: "Envío archivos para sublimación 1.58", files: ["LOS PIBES 26 - CAMISETAS.jpg"] })).toBe(false);
    expect(looksLikeReceipt({ text: "¿cuánto es la seña?" })).toBe(false);
    expect(looksLikeReceipt({ text: "quiero cancelar el pedido" })).toBe(false);
  });
});
