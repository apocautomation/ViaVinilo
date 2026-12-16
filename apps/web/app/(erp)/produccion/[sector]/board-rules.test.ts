import { describe, expect, it } from "vitest";
import type { BoardColumn } from "@viavinilo/contracts";
import {
  afterDownloadIntent,
  ageLabel,
  boardQuery,
  dropIntent,
  dropVerdict,
  flowOf,
  isLate,
  nextActionLabel,
  nextIntent,
  waitingDeposit,
} from "./board-rules";

const card = (over: Partial<Parameters<typeof dropIntent>[0]> = {}) => ({
  status: "RECEIVED" as const,
  next: "QUOTED" as const,
  other: ["FILE_ERROR", "CANCELLED"] as const,
  quotedAmount: null,
  skipDepositTo: null,
  previous: null,
  ...over,
});

describe("botón de avance del tablero", () => {
  it("sin paso siguiente no hace nada", () => {
    expect(nextIntent(card({ next: null }))).toEqual({ kind: "none" });
  });
  it("para cotizar sin precio abre el panel en modo cotizar", () => {
    expect(nextIntent(card())).toEqual({ kind: "panel", mode: "quote" });
  });
  it("con precio cargado avanza directo", () => {
    expect(nextIntent(card({ quotedAmount: "1000.00" }))).toEqual({ kind: "move", to: "QUOTED" });
    expect(nextIntent(card({ status: "QUOTED", next: "PRINTED" }))).toEqual({ kind: "move", to: "PRINTED" });
  });
});

describe("D-168: descargar el archivo", () => {
  it("D-168: un pedido recibido pasa a descargado al bajar el archivo, si el tablero tiene ese paso", () => {
    expect(afterDownloadIntent({ status: "RECEIVED", next: "DOWNLOADED" })).toEqual({ kind: "move", to: "DOWNLOADED" });
  });

  it("D-168: en otro paso, o en un tablero sin descargado, no cambia nada", () => {
    expect(afterDownloadIntent({ status: "RECEIVED", next: "QUOTED" })).toEqual({ kind: "none" });
    expect(afterDownloadIntent({ status: "PREPARED", next: "QUOTED" })).toEqual({ kind: "none" });
    expect(afterDownloadIntent({ status: "QUOTED", next: "DEPOSIT_RECEIVED" })).toEqual({ kind: "none" });
  });
});

describe("D-086: soltar una tarjeta en una columna", () => {
  it("en su misma columna no hace nada", () => {
    expect(dropIntent(card(), "RECEIVED", false)).toEqual({ kind: "none" });
  });
  it("en la columna siguiente vale lo mismo que el botón", () => {
    expect(dropIntent(card(), "QUOTED", false)).toEqual({ kind: "panel", mode: "quote" });
    expect(dropIntent(card({ quotedAmount: "10" }), "QUOTED", false)).toEqual({ kind: "move", to: "QUOTED" });
  });
  it("en Archivo con error pide el motivo", () => {
    expect(dropIntent(card(), "FILE_ERROR", false)).toEqual({ kind: "panel", mode: "error" });
  });
  it("en Impreso sin seña: el dueño lo autoriza, el resto recibe un aviso", () => {
    const waiting = card({ status: "QUOTED", next: "DEPOSIT_RECEIVED", other: [], skipDepositTo: "PRINTED" });
    expect(dropIntent(waiting, "PRINTED", true)).toEqual({ kind: "panel", mode: "force" });
    expect(dropIntent(waiting, "PRINTED", false)).toEqual({
      kind: "toast",
      message: "Primero hay que registrar la seña.",
    });
  });
  it("D-152: en Sublimación el dueño suelta sin seña en 'Listo para retirar'", () => {
    const waiting = card({ status: "QUOTED", next: "DEPOSIT_RECEIVED", other: [], skipDepositTo: "READY" });
    expect(dropIntent(waiting, "READY", true)).toEqual({ kind: "panel", mode: "force" });
    expect(dropIntent(waiting, "PRINTED", true).kind).toBe("toast");
  });
  it("D-160: en la columna anterior vuelve el pedido un paso; más atrás no", () => {
    const printed = card({ status: "PRINTED", next: "READY", previous: { status: "QUOTED", label: "Cotizado" } });
    expect(dropIntent(printed, "QUOTED", false)).toEqual({ kind: "back" });
    expect(dropVerdict(printed, "QUOTED", false)).toBe("ok");
    expect(dropIntent(printed, "RECEIVED", false).kind).toBe("toast");
    const paid = card({ status: "DEPOSIT_RECEIVED", next: "PRINTED", previous: { status: "QUOTED", label: "Cotizado" } });
    expect(dropIntent(paid, "QUOTED", false)).toEqual({ kind: "panel", mode: "view" });
  });
  it("no deja saltear pasos", () => {
    expect(dropIntent(card(), "READY", true)).toEqual({
      kind: "toast",
      message: "Los pasos no se pueden saltear: el pedido avanza de a un paso.",
    });
  });
  it("marca la columna como válida solo para el paso siguiente o el error de archivo", () => {
    expect(dropVerdict(card(), "QUOTED", false)).toBe("ok");
    expect(dropVerdict(card(), "FILE_ERROR", false)).toBe("ok");
    expect(dropVerdict(card(), "READY", true)).toBe("no");
    expect(dropVerdict(card({ other: [] }), "FILE_ERROR", false)).toBe("no");
    const waiting = card({ status: "QUOTED", next: "DEPOSIT_RECEIVED", other: [], skipDepositTo: "PRINTED" });
    expect(dropVerdict(waiting, "PRINTED", true)).toBe("ok");
    expect(dropVerdict(waiting, "PRINTED", false)).toBe("no");
  });
});

describe("filtros del tablero", () => {
  it("arma la consulta solo con los filtros puestos", () => {
    expect(
      boardQuery({ sector: "DTF", q: "  ", machineId: "", service: "", variant: "", groupByMaterial: false }),
    ).toBe("sector=DTF");
    expect(
      boardQuery({
        sector: "DTF",
        q: " vv-12 ",
        machineId: "m1",
        service: "LATEX",
        variant: "v1",
        groupByMaterial: true,
      }),
    ).toBe("sector=DTF&q=vv-12&machineId=m1&service=LATEX&variant=v1&groupByMaterial=true");
    // D-187: «Ver las dos sucursales» va solo si está prendido.
    expect(boardQuery({ sector: "DTF", q: "", machineId: "", service: "", variant: "", groupByMaterial: false, bothBranches: true })).toBe("sector=DTF&bothBranches=true");
  });
});

describe("tiempo en el paso", () => {
  const now = Date.parse("2026-11-27T12:00:00Z");
  const ago = (min: number) => new Date(now - min * 60_000).toISOString();
  it("muestra minutos, horas o días", () => {
    expect(ageLabel(ago(5), now)).toBe("5 min");
    expect(ageLabel(ago(135), now)).toBe("2 h 15 min");
    expect(ageLabel(ago(60 * 50), now)).toBe("2 d");
  });
  it("una hora del futuro cuenta como cero", () => {
    expect(ageLabel(ago(-10), now)).toBe("0 min");
  });
  it("más de 2 h en el mismo paso se marca", () => {
    expect(isLate(ago(120), now)).toBe(false);
    expect(isLate(ago(121), now)).toBe(true);
  });
});

describe("seña y pasos", () => {
  it("espera seña solo si la pide, no está paga y es el paso siguiente", () => {
    const base = { depositRequired: true, depositPaidAt: null, next: "DEPOSIT_RECEIVED" as const };
    expect(waitingDeposit(base)).toBe(true);
    expect(waitingDeposit({ ...base, depositPaidAt: "2026-11-27T10:00:00Z" })).toBe(false);
    expect(waitingDeposit({ ...base, depositRequired: false })).toBe(false);
    expect(waitingDeposit({ ...base, next: "PRINTED" })).toBe(false);
  });
  it("la secuencia deja afuera el error de archivo, el alta pendiente y la columna de seña", () => {
    const col = (key: string, status: BoardColumn["status"]): BoardColumn => ({
      key,
      status,
      label: key,
      cards: [],
    });
    const flow = flowOf([
      col("PENDING_SIGNUP", "PENDING_SIGNUP"),
      col("RECEIVED", "RECEIVED"),
      col("FILE_ERROR", "FILE_ERROR"),
      col("QUOTED", "QUOTED"),
      col("AWAITING_DEPOSIT", "QUOTED"),
      col("PRINTED", "PRINTED"),
    ]);
    expect(flow).toEqual(["RECEIVED", "QUOTED", "PRINTED"]);
  });
});

describe("texto del botón de avance", () => {
  it("D-194: a «Imprimiendo» se pasa con «Marcar imprimiendo», no «impreso»", () => {
    expect(nextActionLabel("PRINTED")).toBe("Marcar imprimiendo");
  });
});
