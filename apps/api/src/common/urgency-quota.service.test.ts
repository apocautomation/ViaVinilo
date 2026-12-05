import { BadRequestException, ConflictException, UnprocessableEntityException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import { UrgencyQuotaService } from "./urgency-quota.service";

type FakeJob = { id: string; sectorId?: string; measure: string | null; requestedSpecs?: unknown };
type JobWhere = { id?: { not?: string }; sectorId?: string };

const SECTORS: Record<string, { id: string; code: string; parent: { id: string; code: string } | null }> = {
  dtf: { id: "dtf", code: "DTF", parent: null },
  subli: { id: "subli", code: "SUBLIMACION", parent: null },
  latex: { id: "latex", code: "LATEX", parent: { id: "gf", code: "GRAN_FORMATO" } },
};

function makeFakeDb(settingValue: unknown, jobs: FakeJob[]) {
  return {
    $executeRaw: vi.fn().mockResolvedValue(1),
    appSetting: {
      findUnique: vi.fn().mockResolvedValue(settingValue === undefined ? null : { key: "urgency-quota", value: settingValue }),
    },
    sector: {
      findUniqueOrThrow: vi.fn().mockImplementation(async ({ where }: { where: { id?: string; code?: string } }) => {
        const found = Object.values(SECTORS).find((s) => s.id === where.id || s.code === where.code);
        if (!found) throw new Error("not found");
        return { id: found.id, code: found.code };
      }),
    },
    jobOrder: {
      findMany: vi.fn().mockImplementation(async (args?: { where?: JobWhere }) => {
        const excluded = args?.where?.id?.not;
        const board = args?.where?.sectorId;
        return jobs.filter((j) => j.id !== excluded && (!board || (j.sectorId ?? "dtf") === board));
      }),
    },
  };
}

const DTF = { id: "dtf", code: "DTF" };

describe("UrgencyQuotaService (D-151, D-153)", () => {
  it("D-151: suma metros lineales en curso y excluye el propio pedido al revalidar", async () => {
    const db = makeFakeDb({ maxMeters: 10 }, [
      { id: "j1", measure: "58 x 50 cm", requestedSpecs: { measures: [{ heightCm: 50 }], copies: 3 } },
      { id: "j2", measure: "58 x 25 cm" },
    ]);
    const svc = new UrgencyQuotaService(db as never);
    expect(await svc.usedMeters(DTF)).toBe(1.75);
    expect(await svc.usedMeters(DTF, db as never, "j1")).toBe(0.25);
  });

  it("D-151: assertForCustomer bloquea cupo en 0, fuera de horario, sin medidas o sin espacio", async () => {
    const noon = new Date("2026-12-03T12:00:00-03:00");
    const late = new Date("2026-12-03T16:00:00-03:00");

    const disabledDb = makeFakeDb({ maxMeters: 0 }, []);
    await expect(new UrgencyQuotaService(disabledDb as never).assertForCustomer(disabledDb as never, "dtf", 1, { now: noon })).rejects.toThrow(ConflictException);

    const scheduledDb = makeFakeDb({ maxMeters: 5, weekdayFrom: "08:00", weekdayTo: "15:00" }, [{ id: "j1", measure: "58 x 400 cm" }]);
    const svc = new UrgencyQuotaService(scheduledDb as never);
    await expect(svc.assertForCustomer(scheduledDb as never, "dtf", 1, { now: late })).rejects.toThrow(ConflictException);
    // Con checkHours: false (edición de un urgente ya creado), ignora el horario y valida solo metros.
    await expect(svc.assertForCustomer(scheduledDb as never, "dtf", 1, { now: late, checkHours: false })).resolves.toBeUndefined();
    await expect(svc.assertForCustomer(scheduledDb as never, "dtf", 1.5, { now: noon })).rejects.toThrow(ConflictException);
    await expect(svc.assertForCustomer(scheduledDb as never, "dtf", null, { now: noon })).rejects.toThrow(BadRequestException);
    expect(scheduledDb.$executeRaw).toHaveBeenCalled();
  });

  it("D-151: assertForStaff exige medida y respeta metros sin mirar el horario", async () => {
    const db = makeFakeDb({ maxMeters: 2, weekdayFrom: "00:00", weekdayTo: "00:01" }, [{ id: "j1", measure: "58 x 150 cm" }]);
    const svc = new UrgencyQuotaService(db as never);
    await expect(svc.assertForStaff(db as never, "dtf", null)).rejects.toThrow(UnprocessableEntityException);
    await expect(svc.assertForStaff(db as never, "dtf", 0.5)).resolves.toBeUndefined();
    await expect(svc.assertForStaff(db as never, "dtf", 0.6)).rejects.toThrow(ConflictException);

    const zeroDb = makeFakeDb({ maxMeters: 0 }, []);
    await expect(new UrgencyQuotaService(zeroDb as never).assertForStaff(zeroDb as never, "dtf", 0.5)).rejects.toThrow(ConflictException);
  });

  it("D-153: cada tablero cuenta sus urgentes contra su propio cupo", async () => {
    const db = makeFakeDb({ maxMeters: 60, bySector: { DTF: 2 } }, [
      { id: "d1", sectorId: "dtf", measure: "58 x 200 cm" },
      { id: "s1", sectorId: "subli", measure: "58 x 1000 cm" },
    ]);
    const svc = new UrgencyQuotaService(db as never);
    // DTF ya usó sus 2 m: no entra otro urgente, aunque el general tenga lugar.
    await expect(svc.assertForStaff(db as never, "dtf", 0.5)).rejects.toThrow(ConflictException);
    // Sublimación usa el general (60 m) y solo cuenta lo suyo (10 m).
    await expect(svc.assertForStaff(db as never, "subli", 50)).resolves.toBeUndefined();
    await expect(svc.assertForStaff(db as never, "subli", 50.5)).rejects.toThrow(ConflictException);
    const boards = await svc.perBoard([{ ...DTF, name: "DTF" }, { id: "subli", code: "SUBLIMACION", name: "Sublimación" }]);
    expect(boards).toEqual([
      { code: "DTF", name: "DTF", own: 2, maxMeters: 2, usedMeters: 2, leftMeters: 0 },
      { code: "SUBLIMACION", name: "Sublimación", own: null, maxMeters: 60, usedMeters: 10, leftMeters: 50 },
    ]);
  });

  it("D-156: cada servicio de Gran Formato tiene su cupo y solo cuenta sus urgentes", async () => {
    const db = makeFakeDb({ maxMeters: 60, bySector: { GRAN_FORMATO: 5, LATEX: 1 } }, [{ id: "g1", sectorId: "gf", measure: "100 x 400 cm" }]);
    const svc = new UrgencyQuotaService(db as never);
    expect(await svc.boardOf({ id: "latex" })).toEqual({ id: "latex", code: "LATEX" });
    // Los 4 m de Gran Formato no le sacan lugar a Látex, que tiene 1 m propio.
    await expect(svc.assertForStaff(db as never, "latex", 1)).resolves.toBeUndefined();
    await expect(svc.assertForStaff(db as never, "latex", 1.5)).rejects.toThrow(ConflictException);
  });
});
