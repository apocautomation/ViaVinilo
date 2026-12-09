import { describe, expect, it } from "vitest";
import { arrangeColumns, moveColumn, parseOrders, parsePositions, sortCards } from "./column-order";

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

  it("D-148: los urgentes van primero, en cualquiera de los dos órdenes", () => {
    const withUrgent = [...cards.map((c) => ({ ...c, urgent: false })), { id: "u", createdAt: "2026-12-01T12:00:00Z", urgent: true }];
    expect(sortCards(withUrgent, "oldest-first").map((c) => c.id)).toEqual(["u", "a", "b", "c"]);
    expect(sortCards(withUrgent, "newest-first").map((c) => c.id)).toEqual(["u", "c", "b", "a"]);
  });

  it("D-130: lo guardado en el navegador se lee sin romperse si está mal", () => {
    expect(parseOrders('{"RECEIVED":"newest-first","QUOTED":"x"}')).toEqual({ RECEIVED: "newest-first" });
    expect(parseOrders("no es json")).toEqual({});
    expect(parseOrders(null)).toEqual({});
    expect(parseOrders("3")).toEqual({});
  });
});

describe("D-169: mover columnas desde el menú", () => {
  const cols = ["RECEIVED", "DOWNLOADED", "PREPARED", "QUOTED"].map((key) => ({ key }));
  const keys = (list: { key: string }[]) => list.map((c) => c.key);

  it("D-169: corre una columna un lugar para adelante o para atrás; en el borde queda igual", () => {
    expect(moveColumn(keys(cols), "PREPARED", -1)).toEqual(["RECEIVED", "PREPARED", "DOWNLOADED", "QUOTED"]);
    expect(moveColumn(keys(cols), "PREPARED", 1)).toEqual(["RECEIVED", "DOWNLOADED", "QUOTED", "PREPARED"]);
    expect(moveColumn(keys(cols), "RECEIVED", -1)).toEqual(keys(cols));
    expect(moveColumn(keys(cols), "QUOTED", 1)).toEqual(keys(cols));
  });

  it("D-169: muestra las columnas en el orden guardado; sin nada guardado, en el de los pasos", () => {
    expect(keys(arrangeColumns(cols, undefined))).toEqual(keys(cols));
    expect(keys(arrangeColumns(cols, ["QUOTED", "RECEIVED", "DOWNLOADED", "PREPARED"]))).toEqual(["QUOTED", "RECEIVED", "DOWNLOADED", "PREPARED"]);
  });

  it("D-169: una columna que no estaba guardada queda en su lugar; una guardada que ya no existe se ignora", () => {
    expect(keys(arrangeColumns(cols, ["QUOTED", "RECEIVED", "PRINTED"]))).toEqual(["QUOTED", "DOWNLOADED", "PREPARED", "RECEIVED"]);
  });

  it("D-169: lo guardado en el navegador se lee sin confiar en su forma", () => {
    expect(parsePositions("{roto")).toEqual({});
    expect(parsePositions(JSON.stringify({ DTF: ["A", "B"], TPU: "x", UV: [1] }))).toEqual({ DTF: ["A", "B"] });
  });
});
