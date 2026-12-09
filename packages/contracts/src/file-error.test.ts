import { describe, expect, it } from "vitest";
import { awaitsCorrectedFile, fileErrorState } from "./file-error";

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
