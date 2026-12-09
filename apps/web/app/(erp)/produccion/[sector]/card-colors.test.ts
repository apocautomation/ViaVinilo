import { describe, expect, it } from "vitest";
import { CARD_COLORS } from "./card-colors";

describe("D-179: guía de colores del tablero", () => {
  it("D-179: explica urgente, efecto especial, cada sucursal y envío; el rojo primero porque tapa a los demás", () => {
    expect(CARD_COLORS.map((c) => `${c.name}: ${c.meaning}`)).toEqual([
      "Rojo: Urgente. Tapa a todos los otros colores.",
      "Verde: Efecto especial de DTF Textil: cualquier opción que no sea Normal (Glitter, Dorado…).",
      "Naranja: Se entrega en Av. Chile.",
      "Azul: Se entrega en San Juan.",
      "Violeta: Va por envío.",
    ]);
  });
});
