import { describe, expect, it } from "vitest";
import {
  BEFORE_QUOTE_STATUSES,
  DEFAULT_SECTOR_SEQUENCES,
  customerStatus,
  customerSteps,
  UNPRINTED_STATUSES,
  JOB_STATUSES,
  JOB_STATUS_LABELS,
  OFF_SEQUENCE_STATUSES,
} from "./job-status";
import { SECTOR_CODES } from "./sectors";

describe("estados de la orden", () => {
  it("todos los estados tienen texto para el cliente", () => {
    for (const status of JOB_STATUSES) expect(JOB_STATUS_LABELS[status].length).toBeGreaterThan(0);
  });

  it("D-188: los pasos se llaman «Imprimiendo» y «Listo para retirar»", () => {
    expect(JOB_STATUS_LABELS.PRINTED).toBe("Imprimiendo");
    expect(JOB_STATUS_LABELS.READY).toBe("Listo para retirar");
  });

  it("cada sector tiene secuencia, empieza en RECEIVED y termina en DELIVERED", () => {
    for (const code of SECTOR_CODES) {
      const seq = DEFAULT_SECTOR_SEQUENCES[code];
      expect(seq[0]).toBe("RECEIVED");
      expect(seq.at(-1)).toBe("DELIVERED");
      expect(new Set(seq).size).toBe(seq.length);
    }
  });

  it("las secuencias no incluyen estados fuera de secuencia", () => {
    for (const code of SECTOR_CODES) {
      for (const status of OFF_SEQUENCE_STATUSES) {
        expect(DEFAULT_SECTOR_SEQUENCES[code]).not.toContain(status);
      }
    }
  });

  it("D-013: Seña recibida va después de Cotizado y antes de imprimir en todos los sectores", () => {
    for (const code of SECTOR_CODES) {
      const seq = DEFAULT_SECTOR_SEQUENCES[code];
      const quoted = seq.indexOf("QUOTED");
      const deposit = seq.indexOf("DEPOSIT_RECEIVED");
      // D-152: en Sublimación lo que sigue a la seña es "Listo para retirar" (READY).
      const printed = seq.indexOf(code === "SUBLIMACION" ? "READY" : "PRINTED");
      expect(quoted).toBeGreaterThanOrEqual(0);
      expect(deposit).toBe(quoted + 1);
      expect(printed).toBe(deposit + 1);
    }
  });

  it("D-152: la calandra solo existe en Calandrado, después de Impreso", () => {
    for (const code of SECTOR_CODES) {
      const seq = DEFAULT_SECTOR_SEQUENCES[code];
      const hasCalender = seq.includes("CALENDERING");
      expect(hasCalender).toBe(code === "CALANDRADO");
      if (hasCalender) {
        expect(seq.indexOf("CALENDERING")).toBe(seq.indexOf("PRINTED") + 1);
      }
    }
  });
});

describe("D-168: archivo descargado y archivo preparado", () => {
  it("D-168: DTF Textil, DTF UV y TPU pasan por descargado y preparado entre recibido y cotizado", () => {
    for (const code of ["DTF", "DTF_UV", "TPU"] as const) {
      expect(DEFAULT_SECTOR_SEQUENCES[code].slice(0, 4)).toEqual(["RECEIVED", "DOWNLOADED", "PREPARED", "QUOTED"]);
    }
  });

  it("D-168: los demás tableros no tienen esos pasos", () => {
    for (const [code, seq] of Object.entries(DEFAULT_SECTOR_SEQUENCES)) {
      if (["DTF", "DTF_UV", "TPU"].includes(code)) continue;
      expect(seq).not.toContain("DOWNLOADED");
      expect(seq).not.toContain("PREPARED");
    }
  });

  it("D-168: antes de cotizar son recibido, descargado y preparado; el cliente los ve como recibido", () => {
    expect(BEFORE_QUOTE_STATUSES).toEqual(["RECEIVED", "DOWNLOADED", "PREPARED"]);
    expect(customerStatus("DOWNLOADED")).toBe("RECEIVED");
    expect(customerStatus("PREPARED")).toBe("RECEIVED");
    expect(customerStatus("PENDING_SIGNUP")).toBe("RECEIVED");
    expect(customerStatus("QUOTED")).toBe("QUOTED");
  });
});

describe("D-168: lo que ve el cliente", () => {
  it("D-168: el recorrido de la app no muestra alta, descargado, preparado, error ni cancelado; la seña solo si la pide", () => {
    const seq = DEFAULT_SECTOR_SEQUENCES.DTF;
    expect(customerSteps(["PENDING_SIGNUP", ...seq, "FILE_ERROR", "CANCELLED"], false)).toEqual(["RECEIVED", "QUOTED", "PRINTED", "READY", "DELIVERED"]);
    expect(customerSteps(seq, true)).toContain("DEPOSIT_RECEIVED");
  });
});

describe("D-171: la indicación del cliente por mail", () => {
  it("D-145, D-171: se suma a un pedido descargado o preparado: no es un archivo nuevo", () => {
    expect(UNPRINTED_STATUSES).toEqual(expect.arrayContaining(["DOWNLOADED", "PREPARED", "QUOTED", "DEPOSIT_RECEIVED"]));
    expect(UNPRINTED_STATUSES).not.toContain("PRINTED");
  });
});
