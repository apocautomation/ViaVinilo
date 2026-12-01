import { describe, expect, it } from "vitest";
import { parseOrders, sortCards } from "./column-order";

const cards = [
  { id: "b", createdAt: "2026-12-01T10:00:00Z" },
  { id: "a", createdAt: "2026-12-01T09:00:00Z" },
  { id: "c", createdAt: "2026-12-01T11:00:00Z" },
];

describe("orden de las tarjetas de una columna (D-130)", () => {
  it("D-130: más nuevos abajo (orden de llegada) o más nuevos arriba", () => {
    expect(sortCards(cards, "oldest-first").map((c) => c.id)).toEqual(["a", "b", "c"]);
    expect(sortCards(cards, "newest-first").map((c) => c.id)).toEqual(["c", "b", "a"]);
    // No toca la lista original.
    expect(cards.map((c) => c.id)).toEqual(["b", "a", "c"]);
  });

  it("D-130: lo guardado en el navegador se lee sin romperse si está mal", () => {
    expect(parseOrders('{"RECEIVED":"newest-first","QUOTED":"x"}')).toEqual({ RECEIVED: "newest-first" });
    expect(parseOrders("no es json")).toEqual({});
    expect(parseOrders(null)).toEqual({});
    expect(parseOrders("3")).toEqual({});
  });
});
