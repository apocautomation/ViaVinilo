import { describe, expect, it } from "vitest";
import { formIntent } from "./order-form";

const fields = (values: Record<string, string>, lists: Record<string, string[]> = {}) =>
  Object.assign((name: string) => values[name] ?? "", { all: (name: string) => lists[name] ?? [] });

describe("D-079: formulario del panel del pedido", () => {
  it("cotiza con precio, seña y hora estimada en hora de Salta", () => {
    expect(
      formIntent(
        "quote",
        fields({ amount: "20.000", deposit: "5.000", etaDate: "27/11/2026", etaTime: "18:00" }),
        "QUOTED",
      ),
    ).toEqual({
      kind: "move",
      body: {
        to: "QUOTED",
        quotedAmount: "20.000",
        depositAmount: "5.000",
        estimatedReadyAt: "2026-11-27T18:00:00-03:00",
      },
    });
  });
  it("sin seña ni fecha manda la seña en null y no manda la fecha", () => {
    expect(formIntent("quote", fields({ amount: "1000" }), "QUOTED")).toEqual({
      kind: "move",
      body: { to: "QUOTED", quotedAmount: "1000", depositAmount: null },
    });
  });
  it("D-196: manda la medida real si se escribió", () => {
    expect(formIntent("quote", fields({ amount: "1000", measure: "58 x 120 cm" }), "QUOTED")).toEqual({
      kind: "move",
      body: { to: "QUOTED", quotedAmount: "1000", depositAmount: null, measure: "58 x 120 cm" },
    });
  });
  it("rechaza una fecha mal escrita", () => {
    expect(formIntent("quote", fields({ amount: "1000", etaDate: "31/02/2026" }), "QUOTED")).toEqual({
      kind: "invalid",
      message: "Escribí la fecha como día/mes/año (por ejemplo 24/11/2026) y la hora en 24 h (18:00).",
    });
  });
  it("rechaza una seña mayor que el precio", () => {
    expect(formIntent("quote", fields({ amount: "1.000", deposit: "2.000" }), "QUOTED")).toEqual({
      kind: "invalid",
      message: "La seña no puede ser mayor que el precio.",
    });
  });
  it("el error de archivo lleva el motivo y la nota si hay", () => {
    expect(formIntent("error", fields({ reason: "r1", note: "borroso" }), "QUOTED")).toEqual({
      kind: "move",
      body: { to: "FILE_ERROR", reasonId: "r1", note: "borroso" },
    });
    expect(formIntent("error", fields({ reason: "r1" }), "QUOTED")).toEqual({
      kind: "move",
      body: { to: "FILE_ERROR", reasonId: "r1", note: undefined },
    });
  });
  it("D-170: el motivo del error se puede escribir sin elegirlo de la lista; sin ninguno de los dos, no se manda", () => {
    expect(formIntent("error", fields({ note: "La medida no coincide con la que pediste" }), "QUOTED")).toEqual({
      kind: "move",
      body: { to: "FILE_ERROR", reasonId: undefined, note: "La medida no coincide con la que pediste" },
    });
    expect(formIntent("error", fields({}), "QUOTED")).toEqual({ kind: "invalid", message: "Elegí el motivo del error o escribilo." });
  });
  it("cancelar manda el motivo", () => {
    expect(formIntent("cancel", fields({ note: "lo pidió el cliente" }), "QUOTED")).toEqual({
      kind: "move",
      body: { to: "CANCELLED", note: "lo pidió el cliente" },
    });
  });
  it("imprimir sin seña pasa directo al paso que sigue a la seña, con force", () => {
    expect(formIntent("force", fields({}), "PRINTED")).toEqual({
      kind: "move",
      body: { to: "PRINTED", force: true, note: undefined },
    });
  });
  it("D-152: en Sublimación imprimir sin seña deja el pedido listo para retirar", () => {
    expect(formIntent("force", fields({}), "READY")).toEqual({
      kind: "move",
      body: { to: "READY", force: true, note: undefined },
    });
    expect(formIntent("force", fields({}), null)).toEqual({ kind: "none" });
  });
  it("eliminar manda el motivo", () => {
    expect(formIntent("delete", fields({ note: "duplicado" }), null)).toEqual({
      kind: "delete",
      reason: "duplicado",
    });
  });
  it("en modo ver no hay nada que mandar", () => {
    expect(formIntent("view", fields({}), "QUOTED")).toEqual({ kind: "none" });
  });
});

describe("D-165: pasar el pedido a otro tablero", () => {
  it("D-165: manda el tablero elegido; sin elegir, lo pide", () => {
    expect(formIntent("board", fields({ board: "DTF_UV" }), null)).toEqual({ kind: "board", sector: "DTF_UV" });
    expect(formIntent("board", fields({}), null)).toEqual({ kind: "invalid", message: "Elegí a qué tablero va." });
  });
});

describe("D-194: juntar con otro pedido", () => {
  it("D-198: manda todos los pedidos tildados; sin tildar, los pide", () => {
    expect(formIntent("group", fields({}, { from: ["job-1", "job-2"] }), null)).toEqual({ kind: "group", from: ["job-1", "job-2"] });
    expect(formIntent("group", fields({}), null)).toEqual({ kind: "invalid", message: "Tildá los pedidos que se juntan con este." });
  });
});
