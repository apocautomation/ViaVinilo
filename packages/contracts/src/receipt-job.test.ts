import { describe, expect, it } from "vitest";
import { receiptToCheck } from "./receipt";

const at = new Date("2026-12-01T12:00:00Z");
const quoted = { status: "QUOTED", quotedAmount: "200000", depositRequired: true, depositPaidAt: null };

describe("pedido con un comprobante para revisar (D-132)", () => {
  it("D-132: con la seña pendiente y el chat marcado, el pedido muestra el comprobante", () => {
    expect(receiptToCheck(quoted, at)).toBe("2026-12-01T12:00:00.000Z");
    // Terminado: el comprobante puede ser del saldo.
    expect(receiptToCheck({ ...quoted, status: "READY", depositPaidAt: at }, at)).not.toBeNull();
  });

  it("D-132: sin comprobante, sin precio, con la seña paga o ya entregado, no", () => {
    expect(receiptToCheck(quoted, null)).toBeNull();
    expect(receiptToCheck({ ...quoted, quotedAmount: null }, at)).toBeNull();
    expect(receiptToCheck({ ...quoted, status: "DEPOSIT_RECEIVED", depositPaidAt: at }, at)).toBeNull();
    expect(receiptToCheck({ ...quoted, status: "QUOTED", depositRequired: false }, at)).toBeNull();
    expect(receiptToCheck({ ...quoted, status: "DELIVERED" }, at)).toBeNull();
    expect(receiptToCheck({ ...quoted, status: "CANCELLED" }, at)).toBeNull();
  });
});
