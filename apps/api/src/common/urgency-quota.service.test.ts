import { BadRequestException, ConflictException, UnprocessableEntityException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import { UrgencyQuotaService } from "./urgency-quota.service";

function makeFakeDb(settingValue: unknown, jobs: { id: string; measure: string | null; requestedSpecs?: unknown }[]) {
  return {
    $executeRaw: vi.fn().mockResolvedValue(1),
    appSetting: {
      findUnique: vi.fn().mockResolvedValue(settingValue === undefined ? null : { key: "urgency-quota", value: settingValue }),
    },
    jobOrder: {
      findMany: vi.fn().mockImplementation(async (args?: { where?: { id?: { not?: string } } }) => {
        const excluded = args?.where?.id?.not;
        return excluded ? jobs.filter((j) => j.id !== excluded) : jobs;
      }),
    },
  };
}

describe("UrgencyQuotaService (D-151)", () => {
  it("D-151: suma metros lineales en curso y excluye el propio pedido al revalidar", async () => {
    const db = makeFakeDb({ maxMeters: 10 }, [
      { id: "j1", measure: "58 x 50 cm", requestedSpecs: { measures: [{ heightCm: 50 }], copies: 3 } },
      { id: "j2", measure: "58 x 25 cm" },
    ]);
    const svc = new UrgencyQuotaService(db as never);
    expect(await svc.usedMeters()).toBe(1.75);
    expect(await svc.usedMeters(db as never, "j1")).toBe(0.25);
  });

  it("D-151: assertForCustomer bloquea cupo en 0, fuera de horario, sin medidas o sin espacio", async () => {
    const noon = new Date("2026-12-03T12:00:00-03:00");
    const late = new Date("2026-12-03T16:00:00-03:00");

    const disabledDb = makeFakeDb({ maxMeters: 0 }, []);
    await expect(new UrgencyQuotaService(disabledDb as never).assertForCustomer(disabledDb as never, 1, { now: noon })).rejects.toThrow(ConflictException);

    const scheduledDb = makeFakeDb({ maxMeters: 5, weekdayFrom: "08:00", weekdayTo: "15:00" }, [{ id: "j1", measure: "58 x 400 cm" }]);
    const svc = new UrgencyQuotaService(scheduledDb as never);
    await expect(svc.assertForCustomer(scheduledDb as never, 1, { now: late })).rejects.toThrow(ConflictException);
    // Con checkHours: false (edición de un urgente ya creado), ignora el horario y valida solo metros.
    await expect(svc.assertForCustomer(scheduledDb as never, 1, { now: late, checkHours: false })).resolves.toBeUndefined();
    await expect(svc.assertForCustomer(scheduledDb as never, 1.5, { now: noon })).rejects.toThrow(ConflictException);
    await expect(svc.assertForCustomer(scheduledDb as never, null, { now: noon })).rejects.toThrow(BadRequestException);
    expect(scheduledDb.$executeRaw).toHaveBeenCalled();
  });

  it("D-151: assertForStaff exige medida y respeta metros sin mirar el horario", async () => {
    const db = makeFakeDb({ maxMeters: 2, weekdayFrom: "00:00", weekdayTo: "00:01" }, [{ id: "j1", measure: "58 x 150 cm" }]);
    const svc = new UrgencyQuotaService(db as never);
    await expect(svc.assertForStaff(db as never, null)).rejects.toThrow(UnprocessableEntityException);
    await expect(svc.assertForStaff(db as never, 0.5)).resolves.toBeUndefined();
    await expect(svc.assertForStaff(db as never, 0.6)).rejects.toThrow(ConflictException);

    const zeroDb = makeFakeDb({ maxMeters: 0 }, []);
    await expect(new UrgencyQuotaService(zeroDb as never).assertForStaff(zeroDb as never, 0.5)).rejects.toThrow(ConflictException);
  });
});
