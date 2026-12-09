import { describe, expect, it } from "vitest";
import { awaitsCorrectedFile, correctionTarget, damagedFiles, fileErrorState, isCorrectionFor, sameMeasure } from "./file-error";

describe("D-166: por qué está en «Archivo con error»", () => {
  it("D-166: con un motivo en espera, el pedido está en espera y no se pide otro archivo", () => {
    const state = fileErrorState({ status: "FILE_ERROR", onHold: true, lastError: { note: null, reason: { label: "Esperando tela del cliente" } } });
    expect(state).toEqual({ kind: "hold", reason: "Esperando tela del cliente" });
  });

  it("D-166: un problema del archivo junta el motivo y el detalle del control automático", () => {
    const state = fileErrorState({ status: "FILE_ERROR", onHold: false, lastError: { note: "Control automático: 120 dpi.", reason: { label: "Resolución baja" } } });
    expect(state).toEqual({ kind: "file", detail: "Resolución baja. 120 dpi" });
    expect(fileErrorState({ status: "FILE_ERROR", onHold: false, lastError: undefined })).toEqual({ kind: "file", detail: null });
  });

  it("D-166: fuera de «Archivo con error» no hay estado, aunque haya quedado la marca de espera", () => {
    expect(fileErrorState({ status: "RECEIVED", onHold: true, lastError: { note: null, reason: { label: "Esperando tela del cliente" } } })).toBeNull();
  });
});

describe("D-166: un archivo nuevo es el corregido solo si el pedido lo espera", () => {
  it("D-166: en error por el archivo sí; en espera o en otro paso, no", () => {
    expect(awaitsCorrectedFile({ status: "FILE_ERROR", onHold: false })).toBe(true);
    expect(awaitsCorrectedFile({ status: "FILE_ERROR", onHold: true })).toBe(false);
    expect(awaitsCorrectedFile({ status: "RECEIVED", onHold: false })).toBe(false);
  });
});

describe("D-171: el archivo corregido es para la misma medida", () => {
  it("D-171: con la misma medida (o girada) corrige el pedido; con otra, es otro pedido", () => {
    const job = [{ widthCm: 28, heightCm: 50 }];
    expect(sameMeasure([{ widthCm: 28, heightCm: 50 }], job)).toBe(true);
    expect(sameMeasure([{ widthCm: 50, heightCm: 28.5 }], job)).toBe(true);
    expect(sameMeasure([{ widthCm: 58, heightCm: 100 }], job)).toBe(false);
  });

  it("D-171: si alguno no dice una sola medida, no hay con qué comparar y se toma como el corregido", () => {
    expect(sameMeasure([], [{ widthCm: 28, heightCm: 50 }])).toBe(true);
    expect(sameMeasure([{ widthCm: 28, heightCm: 50 }], [])).toBe(true);
    expect(sameMeasure([{ widthCm: 10, heightCm: 10 }, { widthCm: 20, heightCm: 20 }], [{ widthCm: 28, heightCm: 50 }])).toBe(true);
  });
});

describe("D-173: el archivo corregido reemplaza al dañado", () => {
  const a = { id: "a", filename: "remera.png" };
  const b = { id: "b", filename: "logo.png" };
  it("D-173: con un solo archivo, ese; con varios, el que marcó el control; si no se sabe, ninguno", () => {
    expect(damagedFiles([a], null)).toEqual([a]);
    expect(damagedFiles([a, b], { verdict: "error", file: "logo.png" })).toEqual([b]);
    expect(damagedFiles([a, b], { verdict: "ok", file: "logo.png" })).toEqual([]);
    expect(damagedFiles([a, b], null)).toEqual([]);
    // Dos con el mismo nombre: solo el último, el que se controló.
    const a2 = { id: "a2", filename: "remera.png" };
    expect(damagedFiles([a, b, a2], { verdict: "error", file: "remera.png" })).toEqual([a2]);
  });
});

describe("D-171: qué pedido corrige el archivo nuevo", () => {
  const job = { status: "FILE_ERROR", onHold: false, requestedSpecs: { measures: [{ raw: "58 x 100 cm", widthCm: 58, heightCm: 100 }] }, description: null, measure: null };
  it("D-171: si el error era la medida, el corregido trae otra medida y corrige igual", () => {
    const other = [{ widthCm: 50, heightCm: 70 }];
    const error = (code: string) => [{ note: null, reason: { code, label: code } }];
    expect(isCorrectionFor({ ...job, events: error("LOW_RESOLUTION") }, other)).toBe(false);
    expect(isCorrectionFor({ ...job, events: error("SIZE_MISMATCH") }, other)).toBe(true);
  });
  it("D-086: vale la medida que corrigió el taller, no la que escribió el cliente", () => {
    const edited = { ...job, requestedSpecs: { ...job.requestedSpecs, measureEdited: true }, measure: "50 x 70 cm", events: [] };
    expect(isCorrectionFor(edited, [{ widthCm: 50, heightCm: 70 }])).toBe(true);
  });
  it("D-171: con dos pedidos esperando el corregido no se adivina cuál es", () => {
    const one = { ...job, events: [] };
    expect(correctionTarget([one], [{ widthCm: 58, heightCm: 100 }])).toBe(one);
    expect(correctionTarget([one, { ...one }], [{ widthCm: 58, heightCm: 100 }])).toBeNull();
    expect(correctionTarget([], [])).toBeNull();
  });
});
