import { describe, expect, it } from "vitest";
import { countsOf, dismiss, newLoudNotices, pruneDismissed, visibleNotices, type Notice } from "./notice-alerts";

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

describe("borrar avisos (D-129)", () => {
  it("D-129: se borra uno o todos, y vuelven solo si entra algo nuevo", () => {
    const items = [notice("receipt", 2, true), notice("unread", 5, true)];
    const one = dismiss({}, items, "receipt");
    expect(visibleNotices(items, one).map((n) => n.kind)).toEqual(["unread"]);
    const all = dismiss(one, items);
    expect(visibleNotices(items, all)).toEqual([]);
    // Entra otro comprobante: vuelve a aparecer.
    expect(visibleNotices([notice("receipt", 3, true), notice("unread", 5, true)], all).map((n) => n.kind)).toEqual(["receipt"]);
  });

  it("D-129: si se atendió algo, lo borrado baja con la cantidad y lo nuevo avisa", () => {
    const pruned = pruneDismissed({ unread: 5, receipt: 1 }, [notice("unread", 2, true)]);
    expect(pruned).toEqual({ unread: 2 });
    expect(visibleNotices([notice("unread", 3, true)], pruned).map((n) => n.kind)).toEqual(["unread"]);
  });
});
