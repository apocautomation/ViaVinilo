import { describe, expect, it } from "vitest";
import { MAX_UPLOAD_BYTES } from "@viavinilo/contracts";
import { fileSizeError, progressPercent, sectorCodeFor, editFields } from "./upload";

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
