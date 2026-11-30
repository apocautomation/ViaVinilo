import { describe, expect, it } from "vitest";
import { pickupDays, typedHour } from "./pickup-days";

describe("fecha de retiro rápida (D-125)", () => {
  it("D-125: ofrece hoy y mañana, en hora de Salta", () => {
    // Martes 1/12/2026 a las 23:30 de Salta (02:30 UTC del miércoles): sigue siendo martes.
    expect(pickupDays(new Date("2026-12-02T02:30:00Z"))).toEqual([
      { label: "Hoy", date: "01/12/2026" },
      { label: "Mañana", date: "02/12/2026" },
    ]);
  });

  it("D-125: el sábado, en lugar de mañana (domingo) ofrece el lunes", () => {
    expect(pickupDays(new Date("2026-12-05T15:00:00Z"))).toEqual([
      { label: "Hoy", date: "05/12/2026" },
      { label: "Lunes", date: "07/12/2026" },
    ]);
  });
});

describe("hora de retiro (D-127)", () => {
  it("D-127: los dos puntos se ponen solos y solo entran números", () => {
    expect(typedHour("1300")).toBe("13:00");
    expect(typedHour("930")).toBe("9:30");
    expect(typedHour("18")).toBe("18");
    expect(typedHour("18:3")).toBe("18:3");
    expect(typedHour("13h00x5")).toBe("13:00");
  });
});
