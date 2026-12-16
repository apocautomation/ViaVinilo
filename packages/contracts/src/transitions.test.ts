import { describe, expect, it } from "vitest";
import { DEFAULT_SECTOR_SEQUENCES, type JobStatus } from "./job-status";
import { allowedTransitions, canChangeBoard, canGroup, checkTransition, jobActions, previousStep, skipDepositTarget, transitionSchema } from "./transitions";

const dtf = DEFAULT_SECTOR_SEQUENCES.DTF;
const subli = DEFAULT_SECTOR_SEQUENCES.SUBLIMACION;
const calandra = DEFAULT_SECTOR_SEQUENCES.CALANDRADO;

describe("transiciones de estado", () => {
  it("actualización §2.4: se avanza de a un paso y no se puede saltear", () => {
    const ctx = { sequence: dtf, status: "RECEIVED" as const, depositRequired: false };
    expect(allowedTransitions(ctx).next).toBe("DOWNLOADED");
    const skip = checkTransition(ctx, "PRINTED");
    expect(skip).toEqual({ ok: false, reason: "Los pasos no se pueden saltear: falta completar el paso anterior" });
  });

  it("D-168: en DTF Textil no se cotiza sin descargar y preparar; el error de archivo se marca igual", () => {
    expect(checkTransition({ sequence: dtf, status: "RECEIVED", depositRequired: false }, "QUOTED").ok).toBe(false);
    expect(allowedTransitions({ sequence: dtf, status: "DOWNLOADED", depositRequired: false }).next).toBe("PREPARED");
    expect(allowedTransitions({ sequence: dtf, status: "PREPARED", depositRequired: false })).toEqual({ next: "QUOTED", other: ["FILE_ERROR", "CANCELLED"] });
    expect(allowedTransitions({ sequence: dtf, status: "FILE_ERROR", depositRequired: false }).next).toBe("RECEIVED");
  });

  it("D-013: sin seña requerida se pasa de Cotizado a Impreso", () => {
    expect(allowedTransitions({ sequence: dtf, status: "QUOTED", depositRequired: false }).next).toBe("PRINTED");
    expect(checkTransition({ sequence: dtf, status: "QUOTED", depositRequired: false }, "DEPOSIT_RECEIVED").ok).toBe(false);
  });

  it("R-JOB-3: con seña requerida no se puede pasar a Impreso sin 'Seña recibida'", () => {
    const ctx = { sequence: dtf, status: "QUOTED" as const, depositRequired: true };
    expect(allowedTransitions(ctx).next).toBe("DEPOSIT_RECEIVED");
    expect(checkTransition(ctx, "PRINTED")).toEqual({ ok: false, reason: "Primero hay que registrar la seña" });
    expect(checkTransition({ ...ctx, status: "DEPOSIT_RECEIVED" }, "PRINTED").ok).toBe(true);
  });

  it("R-JOB-3: el dueño puede forzar la impresión sin seña", () => {
    const ctx = { sequence: dtf, status: "QUOTED" as const, depositRequired: true };
    expect(checkTransition(ctx, "PRINTED", true)).toEqual({ ok: true, skipsDeposit: true });
    // Forzar no sirve para saltear otros pasos.
    expect(checkTransition({ ...ctx, status: "RECEIVED" }, "PRINTED", true).ok).toBe(false);
  });

  it("Calandrado pasa por calandra después de Impreso", () => {
    expect(allowedTransitions({ sequence: calandra, status: "PRINTED", depositRequired: false }).next).toBe("CALENDERING");
    expect(allowedTransitions({ sequence: dtf, status: "PRINTED", depositRequired: false }).next).toBe("READY");
  });

  it("D-152: en Sublimación se pasa de la seña a 'Listo para retirar', sin calandra", () => {
    expect(subli).toEqual(["RECEIVED", "QUOTED", "DEPOSIT_RECEIVED", "READY", "DELIVERED"]);
    expect(allowedTransitions({ sequence: subli, status: "DEPOSIT_RECEIVED", depositRequired: true }).next).toBe("READY");
    expect(allowedTransitions({ sequence: subli, status: "QUOTED", depositRequired: false }).next).toBe("READY");
  });

  it("D-152: el error de archivo se corta al imprimir aunque el tablero no tenga el paso 'Impreso'", () => {
    expect(allowedTransitions({ sequence: subli, status: "QUOTED", depositRequired: false }).other).toContain("FILE_ERROR");
    expect(allowedTransitions({ sequence: subli, status: "READY", depositRequired: false }).other).not.toContain("FILE_ERROR");
  });

  it("R-JOB-3 / D-152: imprimir sin seña lleva al paso que sigue a la seña en cada tablero", () => {
    expect(skipDepositTarget({ sequence: dtf, status: "QUOTED", depositRequired: true })).toBe("PRINTED");
    expect(skipDepositTarget({ sequence: subli, status: "QUOTED", depositRequired: true })).toBe("READY");
    expect(checkTransition({ sequence: subli, status: "QUOTED", depositRequired: true }, "READY", true)).toEqual({ ok: true, skipsDeposit: true });
    expect(skipDepositTarget({ sequence: dtf, status: "RECEIVED", depositRequired: true })).toBeNull();
    expect(skipDepositTarget({ sequence: dtf, status: "QUOTED", depositRequired: false })).toBeNull();
  });

  it("el error de archivo se marca antes de imprimir y vuelve a 'Archivo recibido'", () => {
    expect(allowedTransitions({ sequence: dtf, status: "QUOTED", depositRequired: false }).other).toContain("FILE_ERROR");
    expect(allowedTransitions({ sequence: dtf, status: "PRINTED", depositRequired: false }).other).not.toContain("FILE_ERROR");
    expect(allowedTransitions({ sequence: dtf, status: "FILE_ERROR", depositRequired: false })).toEqual({
      next: "RECEIVED",
      other: ["CANCELLED"],
    });
  });

  it("entregado y cancelado son finales; alta pendiente solo se puede cancelar", () => {
    expect(allowedTransitions({ sequence: dtf, status: "DELIVERED", depositRequired: false })).toEqual({ next: null, other: [] });
    expect(allowedTransitions({ sequence: dtf, status: "CANCELLED", depositRequired: false })).toEqual({ next: null, other: [] });
    expect(allowedTransitions({ sequence: dtf, status: "PENDING_SIGNUP", depositRequired: false })).toEqual({
      next: null,
      other: ["CANCELLED"],
    });
  });

  it("el pedido exige motivo para el error y nota para cancelar; el precio acepta coma", () => {
    expect(transitionSchema.safeParse({ to: "FILE_ERROR" }).success).toBe(false);
    expect(transitionSchema.safeParse({ to: "CANCELLED" }).success).toBe(false);
    expect(transitionSchema.parse({ to: "QUOTED", quotedAmount: "15000,50" }).quotedAmount).toBe("15000.50");
    expect(transitionSchema.safeParse({ to: "QUOTED", quotedAmount: "-3" }).success).toBe(false);
  });
});

describe("volver al paso anterior (D-160)", () => {
  const at = (status: JobStatus, over: { depositRequired?: boolean; depositPaid?: boolean } = {}) =>
    previousStep({ sequence: dtf, status, depositRequired: over.depositRequired ?? false, depositPaid: over.depositPaid ?? false });

  it("D-160: vuelve un paso, también desde Entregado", () => {
    expect(at("QUOTED")).toBe("PREPARED");
    expect(at("DOWNLOADED")).toBe("RECEIVED");
    expect(at("READY")).toBe("PRINTED");
    expect(at("DELIVERED")).toBe("READY");
  });

  it("D-160: vuelve a 'Seña recibida' solo si la seña está paga (si no, el pedido no pasó por ahí)", () => {
    expect(at("PRINTED", { depositRequired: true, depositPaid: true })).toBe("DEPOSIT_RECEIVED");
    expect(at("PRINTED", { depositRequired: false })).toBe("QUOTED");
    // Impreso sin seña, forzado por el dueño (R-JOB-3).
    expect(at("PRINTED", { depositRequired: true, depositPaid: false })).toBe("QUOTED");
    expect(at("DEPOSIT_RECEIVED", { depositRequired: true, depositPaid: true })).toBe("QUOTED");
    // Pagó una seña y después se recotizó sin seña: tampoco vuelve ahí (no tendría cómo avanzar).
    expect(at("PRINTED", { depositRequired: false, depositPaid: true })).toBe("QUOTED");
  });

  it("D-160: no hay paso anterior en el primero, con error de archivo, con alta pendiente ni cancelado", () => {
    for (const s of ["RECEIVED", "FILE_ERROR", "PENDING_SIGNUP", "CANCELLED"] as const) expect(at(s)).toBeNull();
  });

  it("D-152, D-160: en Sublimación desde 'Listo para retirar' vuelve a la seña o a Cotizado", () => {
    expect(previousStep({ sequence: subli, status: "READY", depositRequired: false, depositPaid: false })).toBe("QUOTED");
    expect(previousStep({ sequence: subli, status: "READY", depositRequired: true, depositPaid: true })).toBe("DEPOSIT_RECEIVED");
  });
});

describe("la sucursal entrega (D-164)", () => {
  const branch = (sequence: readonly JobStatus[], status: JobStatus) => {
    const a = jobActions({ sequence, status, depositRequired: false, depositPaid: false }, "branch");
    return { next: a.next, previous: a.previous };
  };

  it("D-164: de Impreso a listo para retirar y de ahí a Entregado; vuelve solo esos dos pasos", () => {
    expect(branch(dtf, "PRINTED")).toEqual({ next: "READY", previous: null });
    expect(branch(dtf, "READY")).toEqual({ next: "DELIVERED", previous: "PRINTED" });
    expect(branch(dtf, "DELIVERED")).toEqual({ next: null, previous: "READY" });
  });

  it("D-194: la sucursal cotiza desde «Archivo preparado» y puede volver la cotización", () => {
    expect(branch(dtf, "PREPARED")).toEqual({ next: "QUOTED", previous: null });
    expect(branch(dtf, "QUOTED")).toEqual({ next: null, previous: "PREPARED" });
  });

  it("D-194: en un tablero sin preparación cotiza desde «Archivo recibido»", () => {
    const gran = DEFAULT_SECTOR_SEQUENCES.GRAN_FORMATO;
    expect(branch(gran, "RECEIVED")).toEqual({ next: "QUOTED", previous: null });
  });

  it.each(["RECEIVED", "DOWNLOADED", "FILE_ERROR", "PENDING_SIGNUP", "CANCELLED"] as const)("D-164: en %s no tiene botones: es del taller", (status) => {
    expect(jobActions({ sequence: dtf, status, depositRequired: false, depositPaid: false }, "branch")).toEqual({ next: null, other: [], previous: null, skipDepositTo: null });
  });

  it("D-152, D-164: en Sublimación 'listo para retirar' es imprimir: lo marca el taller; la sucursal entrega", () => {
    expect(branch(subli, "QUOTED").next).toBeNull();
    expect(branch(subli, "READY")).toEqual({ next: "DELIVERED", previous: null });
  });

  it("D-164: en Calandrado 'Terminado' lo marca quien calandra", () => {
    const calander = DEFAULT_SECTOR_SEQUENCES.CALANDRADO;
    expect(branch(calander, "PRINTED").next).toBeNull();
    expect(branch(calander, "CALENDERING").next).toBeNull();
    expect(branch(calander, "READY")).toEqual({ next: "DELIVERED", previous: null });
  });

  it("D-164: el taller ve lo de siempre", () => {
    const ctx = { sequence: dtf, status: "QUOTED" as const, depositRequired: true, depositPaid: false };
    expect(jobActions(ctx, "staff")).toEqual({ ...allowedTransitions(ctx), previous: previousStep(ctx), skipDepositTo: skipDepositTarget(ctx) });
  });
});

describe("D-194: juntar pedidos a mano", () => {
  it("D-194: se juntan pedidos por mail, sin urgencia, hasta «Archivo preparado»; la sucursal no", () => {
    const job = (over: Partial<{ source: string; urgent: boolean; status: JobStatus }> = {}) => ({ source: "EMAIL", urgent: false, status: "PREPARED" as JobStatus, ...over });
    expect(canGroup(job(), "staff")).toBe(true);
    expect(canGroup(job({ status: "PENDING_SIGNUP" }), "staff")).toBe(true);
    expect(canGroup(job({ status: "QUOTED" }), "staff")).toBe(false);
    expect(canGroup(job({ status: "FILE_ERROR" }), "staff")).toBe(false);
    expect(canGroup(job({ urgent: true }), "staff")).toBe(false);
    expect(canGroup(job({ source: "COUNTER" }), "staff")).toBe(false);
    expect(canGroup(job(), "branch")).toBe(false);
  });
});

describe("D-165, D-168: pasar a otro tablero", () => {
  it("D-168: descargado y preparado todavía no tienen precio: se pueden pasar de tablero; cotizado, no", () => {
    for (const s of ["PENDING_SIGNUP", "RECEIVED", "DOWNLOADED", "PREPARED", "FILE_ERROR"] as const) expect(canChangeBoard(s, "staff")).toBe(true);
    expect(canChangeBoard("QUOTED", "staff")).toBe(false);
    expect(canChangeBoard("PREPARED", "branch")).toBe(false);
  });
});
