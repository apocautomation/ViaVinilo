import { describe, expect, it } from "vitest";
import { countsOf, newLoudNotices, type Notice } from "./notice-alerts";

const notice = (kind: string, count: number, loud: boolean): Notice => ({ kind, level: "urgent", title: kind, detail: "", href: "/", count, loud });

describe("avisos que hacen ruido (D-128)", () => {
  it("D-128: suena solo lo importante que aumentó, y nunca en la primera consulta", () => {
    const first = [notice("needs_human", 1, true), notice("unquoted", 5, false)];
    expect(newLoudNotices(null, first)).toEqual([]);
    const next = [notice("needs_human", 2, true), notice("receipt", 1, true), notice("unquoted", 9, false), notice("unread", 0, true)];
    expect(newLoudNotices(countsOf(first), next).map((n) => n.kind)).toEqual(["needs_human", "receipt"]);
    // Si baja o queda igual, no suena.
    expect(newLoudNotices(countsOf(next), [notice("needs_human", 2, true)])).toEqual([]);
  });
});
