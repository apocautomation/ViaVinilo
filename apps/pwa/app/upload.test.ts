import { describe, expect, it } from "vitest";
import { MAX_UPLOAD_BYTES } from "@viavinilo/contracts";
import { editFields, fileSizeError, parseMeasureInputs, progressPercent, sectorCodeFor, urgencyChoiceState } from "./upload";

describe("subida de archivos de la app (D-062, D-087)", () => {
  const extra = [{ code: "TPU", name: "TPU" }];

  it("un servicio de la Ayuda entra en su tablero", () => {
    expect(sectorCodeFor("dtf-textil", extra)).toBe("DTF");
  });

  it("D-064: un tablero creado desde el ERP entra con su código", () => {
    expect(sectorCodeFor("sector:TPU", extra)).toBe("TPU");
  });

  it("sin servicio elegido no hay tablero", () => {
    expect(sectorCodeFor(null, extra)).toBeUndefined();
    expect(sectorCodeFor("sector:NO_EXISTE", extra)).toBeUndefined();
  });

  it("un archivo de más de 150 MB no se sube", () => {
    expect(fileSizeError({ size: MAX_UPLOAD_BYTES + 1 })).toBe("El archivo es muy grande: el máximo es 150 MB.");
    expect(fileSizeError({ size: MAX_UPLOAD_BYTES })).toBeNull();
  });

  it("el avance se muestra en porcentaje entero", () => {
    expect(progressPercent(0.333)).toBe(33);
    expect(progressPercent(1)).toBe(100);
  });
});

describe("Modificar este pedido (D-120)", () => {
  const base = { width: "", height: "", unit: "cm" as const, copies: "", variant: null, file: null, fileMode: "replace" as const, note: "" };

  it("D-120: manda solo lo que cambia, con la medida en cm", () => {
    expect(editFields({ ...base, width: "1,5", height: "2", unit: "m", copies: "3", note: " fondo blanco " }, 1)).toEqual({ widthCm: "150", heightCm: "200", copies: "3", note: "fondo blanco" });
    // Las mismas copias que ya tenía no cuentan como cambio.
    expect(editFields({ ...base, copies: "1" }, 1)).toBeNull();
    expect(editFields(base, null)).toBeNull();
  });

  it("D-120: con archivo dice si reemplaza o se suma; una medida a medias o en cero no se manda", () => {
    expect(editFields({ ...base, file: { name: "a.png" }, fileMode: "add" }, null)).toEqual({ fileMode: "add" });
    expect(editFields({ ...base, width: "58" }, null)).toBeNull();
    expect(editFields({ ...base, width: "0", height: "10" }, null)).toBeNull();
  });
});

describe("medidas y botón de urgencia en la app (D-151)", () => {
  it("D-151: convierte cm y metros por cantidad a metros lineales", () => {
    expect(parseMeasureInputs({ width: "58", height: "30", unit: "cm", copies: "2" })).toEqual({
      widthCm: 58,
      heightCm: 30,
      copiesNum: 2,
      measureOk: true,
      copiesOk: true,
      meters: 0.6,
    });
    expect(parseMeasureInputs({ width: "1,5", height: "2,5", unit: "m", copies: "3" })).toEqual({
      widthCm: 150,
      heightCm: 250,
      copiesNum: 3,
      measureOk: true,
      copiesOk: true,
      meters: 7.5,
    });
    expect(parseMeasureInputs({ width: "", height: "100", unit: "cm", copies: "1" }).meters).toBeNull();
  });

  it("D-151: apaga el botón de urgencia cuando no hay cupo, está cerrado o los metros superan el restante", () => {
    expect(urgencyChoiceState(null, 1)).toEqual({ blocked: true, note: null });
    expect(
      urgencyChoiceState({ available: false, reason: "disabled", leftMeters: 0, hoursLabel: null, message: "No disponible" }, 1),
    ).toEqual({ blocked: true, note: "No disponible" });
    expect(
      urgencyChoiceState({ available: true, reason: "ok", leftMeters: 1.5, hoursLabel: null, message: null }, 1.5),
    ).toEqual({ blocked: false, note: null });
    const tooBig = urgencyChoiceState({ available: true, reason: "ok", leftMeters: 1.5, hoursLabel: null, message: null }, 2);
    expect(tooBig.blocked).toBe(true);
    expect(tooBig.note).toContain("cupo de urgencia");
  });
});
