import { describe, expect, it } from "vitest";
import { DEFAULT_DELIVERED_DAYS, deliveredSince, parseDeliveredDays } from "./delivered-history";

describe("historial de entregados (D-184)", () => {
  it("D-184: sin configurar, 10 días; un valor fuera de rango vuelve al de siempre", () => {
    expect(parseDeliveredDays(undefined)).toBe(DEFAULT_DELIVERED_DAYS);
    expect(parseDeliveredDays({ days: 15 })).toBe(15);
    expect(parseDeliveredDays({ days: 0 })).toBe(10);
    expect(parseDeliveredDays({ days: 31 })).toBe(10);
  });

  it("D-184: 1 día es desde hoy a la mañana; 10 días, desde 9 días antes", () => {
    const today = new Date("2026-12-11T03:00:00.000Z");
    expect(deliveredSince(today, 1).toISOString()).toBe("2026-12-11T03:00:00.000Z");
    expect(deliveredSince(today, 10).toISOString()).toBe("2026-12-02T03:00:00.000Z");
  });
});
