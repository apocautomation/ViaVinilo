import { describe, expect, it } from "vitest";
import {
  DEFAULT_URGENCY_QUOTA,
  fitsUrgencyQuota,
  formatMeters,
  formatUrgencyHours,
  isWithinUrgencyHours,
  jobMeters,
  linearMetersOf,
  parseUrgencyQuotaSetting,
  quotaForSector,
  quotaLeft,
  urgencyAvailability,
  urgencyQuotaSchema,
} from "./urgency";

describe("configuración del cupo de urgencia (D-151)", () => {
  it("D-151: valida cupo >= 0 y ventana horaria coherente", () => {
    expect(
      urgencyQuotaSchema.parse({
        maxMeters: "20",
        weekdayFrom: "08:00",
        weekdayTo: "15:00",
        saturdayEnabled: true,
        saturdayFrom: "08:30",
        saturdayTo: "11:30",
      }),
    ).toEqual({
      maxMeters: 20,
      weekdayFrom: "08:00",
      weekdayTo: "15:00",
      saturdayEnabled: true,
      saturdayFrom: "08:30",
      saturdayTo: "11:30",
      bySector: {},
    });

    expect(
      urgencyQuotaSchema.parse({
        maxMeters: 0,
        weekdayFrom: "",
        weekdayTo: "",
        saturdayEnabled: false,
        saturdayFrom: null,
        saturdayTo: null,
      }),
    ).toEqual({
      maxMeters: 0,
      weekdayFrom: null,
      weekdayTo: null,
      saturdayEnabled: false,
      saturdayFrom: null,
      saturdayTo: null,
      bySector: {},
    });

    expect(urgencyQuotaSchema.safeParse({ maxMeters: -1 }).success).toBe(false);
    expect(urgencyQuotaSchema.safeParse({ maxMeters: 20, weekdayFrom: "15:00", weekdayTo: "08:00" }).success).toBe(false);
    expect(urgencyQuotaSchema.safeParse({ maxMeters: 20, weekdayFrom: "08:00", weekdayTo: null }).success).toBe(false);
    expect(
      urgencyQuotaSchema.safeParse({
        maxMeters: 20,
        weekdayFrom: "08:00",
        weekdayTo: "15:00",
        saturdayEnabled: true,
        saturdayFrom: "11:00",
        saturdayTo: "09:00",
      }).success,
    ).toBe(false);
  });

  it("D-151: lo guardado se lee sin romperse", () => {
    expect(parseUrgencyQuotaSetting(null)).toEqual(DEFAULT_URGENCY_QUOTA);
    expect(parseUrgencyQuotaSetting({ maxMeters: -50 })).toEqual(DEFAULT_URGENCY_QUOTA);
    expect(parseUrgencyQuotaSetting("roto")).toEqual(DEFAULT_URGENCY_QUOTA);
    expect(parseUrgencyQuotaSetting({ maxMeters: 12.5 })).toEqual({
      ...DEFAULT_URGENCY_QUOTA,
      maxMeters: 12.5,
    });
  });
});

describe("cupo de urgencia por sector (D-153)", () => {
  it("D-153: cada tablero tiene su cupo; sin uno propio usa el general", () => {
    const setting = parseUrgencyQuotaSetting({ maxMeters: 60, bySector: { DTF: "15", SUBLIMACION: 0 } });
    expect(setting.bySector).toEqual({ DTF: 15, SUBLIMACION: 0 });
    expect(quotaForSector(setting, "DTF").maxMeters).toBe(15);
    expect(quotaForSector(setting, "SUBLIMACION").maxMeters).toBe(0);
    expect(quotaForSector(setting, "CALANDRADO").maxMeters).toBe(60);
    expect(urgencyAvailability(quotaForSector(setting, "DTF"), 15, new Date()).reason).toBe("full");
    expect(urgencyAvailability(quotaForSector(setting, "CALANDRADO"), 15, new Date()).leftMeters).toBe(45);
  });

  it("D-153: un cupo de sector vacío se guarda como 'usa el general' y uno negativo no se acepta", () => {
    expect(urgencyQuotaSchema.parse({ maxMeters: 60, bySector: { DTF: "", LATEX: null, TPU: "8" } }).bySector).toEqual({ TPU: 8 });
    expect(urgencyQuotaSchema.safeParse({ maxMeters: 60, bySector: { DTF: -1 } }).success).toBe(false);
  });
});

describe("cálculo de metros lineales por pedido (D-151)", () => {
  it("D-151: jobMeters suma centímetros × copias y pasa a metros lineales (incluidos trabajos chicos)", () => {
    expect(linearMetersOf(30, 2)).toBe(0.6);
    expect(linearMetersOf(25, 1)).toBe(0.25);
    expect(
      jobMeters({
        measure: "58 x 25 cm",
        requestedSpecs: { measures: [{ raw: "58 x 25 cm", widthCm: 58, heightCm: 25 }], copies: 3 },
      }),
    ).toBe(0.75);
    // Varias medidas declaradas en el mismo mail se suman en cm antes de pasar a metros.
    expect(
      jobMeters({
        requestedSpecs: {
          measures: [
            { raw: "58 x 40 cm", widthCm: 58, heightCm: 40 },
            { raw: "58 x 60 cm", widthCm: 58, heightCm: 60 },
          ],
          copies: 2,
        },
      }),
    ).toBe(2);
    // Largo suelto en metros desde un mail.
    expect(jobMeters({ requestedSpecs: { measures: [{ raw: "3 metros", lengthCm: 300 }] } })).toBe(3);
  });

  it("D-151: respeta la medida corregida en el ERP y devuelve null si no hay medida legible", () => {
    expect(
      jobMeters({
        measure: "58 x 250 cm",
        requestedSpecs: {
          measureEdited: true,
          measures: [{ raw: "58 x 50 cm", widthCm: 58, heightCm: 50 }],
          copies: 2,
        },
      }),
    ).toBe(5);
    expect(jobMeters({ measure: "1,50 x 2 m" })).toBe(2);
    expect(jobMeters({ measure: "58 x 40" })).toBe(0.4);
    expect(jobMeters({ measure: "3 metros" })).toBe(3);
    expect(jobMeters({ measure: null, requestedSpecs: null })).toBeNull();
    expect(jobMeters({ measure: "sin medida", requestedSpecs: { measures: [] } })).toBeNull();
  });

  it("D-202: la medida corregida en el ERP se lee igual que la del mail (D-200): cuenta el alto, no los dos lados", () => {
    const edited = (measure: string, copies = 1) => jobMeters({ measure, requestedSpecs: { measureEdited: true, measures: [], copies } });
    expect(edited("57cm de ancho x 61 cm de largo")).toBe(0.61);
    expect(edited("80 cm de alto por 58 cm de ancho")).toBe(0.8);
    expect(edited("Ancho: 58 cm\nAlto: 100 cm", 2)).toBe(2); // 100 cm × 2 copias
    // Sin unidad, la unidad se supone por el número (D-071), como al controlar el archivo.
    expect(edited("145 de ancho x 80 de alto")).toBe(0.8);
    // Lo que no se puede leer (píxeles) no suma nada.
    expect(edited("58 x 100 cm, el archivo es de 2481x3000")).toBe(1);
    // Escrita dos veces son dos piezas: en el mail se repite en el asunto y el cuerpo, acá no.
    expect(edited("58x100 cm y 58x100 cm")).toBe(2);
    expect(edited("3 m y 3 m")).toBe(6);
  });

  it("D-202: el alto sin unidad cuenta aunque el ancho no se pueda suponer", () => {
    expect(jobMeters({ requestedSpecs: { measures: [{ raw: "143,427 x 713,07" }] } })).toBe(7.1307);
  });

  it("D-202: un largo que repite un lado del par no se cuenta dos veces", () => {
    expect(jobMeters({ measure: "58 cm de ancho por 250 cm de largo (2,5 metros)", requestedSpecs: { measureEdited: true } })).toBe(2.5);
  });
});

describe("ventana horaria y disponibilidad del cupo (D-151)", () => {
  const scheduled = {
    maxMeters: 20,
    weekdayFrom: "08:00",
    weekdayTo: "15:00",
    saturdayEnabled: true,
    saturdayFrom: "08:30",
    saturdayTo: "11:30",
  };

  it("D-151: la ventana horaria valida lunes a viernes, sábados y domingos en hora de Salta", () => {
    // Sin horario configurado: siempre abierto.
    expect(isWithinUrgencyHours(DEFAULT_URGENCY_QUOTA, new Date("2026-12-06T03:00:00-03:00"))).toBe(true);
    // Jueves 03/12/2026 10:00 Salta -> abierto.
    expect(isWithinUrgencyHours(scheduled, new Date("2026-12-03T10:00:00-03:00"))).toBe(true);
    // Jueves 03/12/2026 15:00 Salta -> cerrado (hasta exclusivo).
    expect(isWithinUrgencyHours(scheduled, new Date("2026-12-03T15:00:00-03:00"))).toBe(false);
    // Sábado 05/12/2026 09:00 Salta -> abierto cuando saturdayEnabled = true.
    expect(isWithinUrgencyHours(scheduled, new Date("2026-12-05T09:00:00-03:00"))).toBe(true);
    expect(isWithinUrgencyHours({ ...scheduled, saturdayEnabled: false }, new Date("2026-12-05T09:00:00-03:00"))).toBe(false);
    // Domingo 06/12/2026 10:00 Salta -> cerrado.
    expect(isWithinUrgencyHours(scheduled, new Date("2026-12-06T10:00:00-03:00"))).toBe(false);
    expect(formatUrgencyHours(scheduled)).toBe("de lunes a viernes de 08:00 a 15:00 y sábados de 08:30 a 11:30");
    expect(formatUrgencyHours({ ...scheduled, saturdayEnabled: false })).toBe("de lunes a viernes de 08:00 a 15:00");
  });

  it("D-151: urgencyAvailability y fitsUrgencyQuota contemplan cupo en 0, horario y espacio justo", () => {
    const noon = new Date("2026-12-03T12:00:00-03:00");
    const late = new Date("2026-12-03T16:00:00-03:00");

    expect(quotaLeft(DEFAULT_URGENCY_QUOTA, 7.25)).toBe(12.75);
    expect(quotaLeft(DEFAULT_URGENCY_QUOTA, 25)).toBe(0);

    const disabled = urgencyAvailability({ ...DEFAULT_URGENCY_QUOTA, maxMeters: 0 }, 0, noon);
    expect(disabled.available).toBe(false);
    expect(disabled.reason).toBe("disabled");

    const closed = urgencyAvailability(scheduled, 0, late);
    expect(closed.available).toBe(false);
    expect(closed.reason).toBe("closed");
    expect(closed.message).toContain("08:00 a 15:00");

    const full = urgencyAvailability(scheduled, 20, noon);
    expect(full.available).toBe(false);
    expect(full.reason).toBe("full");

    // Prueba de precisión decimal: 20 - 19,7 = 0,3 m; un pedido de 0,3 m entra justo.
    const tight = urgencyAvailability(scheduled, 19.7, noon);
    expect(tight.available).toBe(true);
    expect(fitsUrgencyQuota(tight, 0.3)).toBe(true);
    expect(fitsUrgencyQuota(tight, 0.31)).toBe(false);
    expect(fitsUrgencyQuota(tight, null)).toBe(false);

    expect(formatMeters(20)).toBe("20");
    expect(formatMeters(1.5)).toBe("1,5");
    expect(formatMeters(0.25)).toBe("0,25");
  });
});
