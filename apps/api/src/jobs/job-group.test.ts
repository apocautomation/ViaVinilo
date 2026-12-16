import { describe, expect, it } from "vitest";
import { groupNote, mergedLinks, mergedSpecs } from "./job-group";

describe("juntar pedidos a mano (D-194)", () => {
  it("D-194: el historial del que queda dice qué pedido se juntó, con el asunto y los archivos", () => {
    expect(groupNote({ number: 12, requestedSpecs: { subject: "Remeras" }, files: [{ filename: "a.pdf" }, { filename: "b.pdf" }] })).toBe("Se juntó el VV-000012 («Remeras»): a.pdf, b.pdf");
    expect(groupNote({ number: 12, requestedSpecs: null, files: [] })).toBe("Se juntó el VV-000012: sin archivos");
  });

  it("D-194: el que queda suma el texto sin lo citado, las medidas y los mails que ya tenía juntados el otro", () => {
    const specs = mergedSpecs(
      { subject: "Uno", body: "Primero", measures: [1], copies: 3, groupedMailIds: ["<a>"] },
      { requestedSpecs: { subject: "Dos", body: "Segundo\n\n> lo citado", measures: [2], groupedMailIds: ["<c>"] }, sourceMessageId: "<b>" },
    );
    expect(specs).toEqual({ subject: "Uno", copies: 3, body: "Primero\n\nOtro mail («Dos»): Segundo", measures: [1, 2], groupedMailIds: ["<a>", "<b>", "<c>"] });
  });

  it("D-194: la medida corregida de uno solo se saca, así cuentan las de los dos; la nota de la app pasa", () => {
    const specs = mergedSpecs({ body: "Uno", measures: [1], measureEdited: true }, { requestedSpecs: { body: "Dos", note: "Con tela jersey", measures: [2] }, sourceMessageId: null });
    expect(specs).toEqual({ body: "Uno\n\nOtro mail: Dos\nCon tela jersey", measures: [1, 2], groupedMailIds: [] });
  });

  it("D-194: con los links del otro ya bajados y ninguno esperando en el que queda, no se vuelven a bajar", () => {
    const at = new Date("2026-12-16T12:00:00Z");
    const kept = { externalLinks: [], linksFetchedAt: null, linksNote: null };
    expect(mergedLinks(kept, { externalLinks: ["https://we.tl/b"], linksFetchedAt: at, linksNote: null })).toEqual({
      externalLinks: ["https://we.tl/b"],
      linksFetchedAt: at,
      linksNote: null,
    });
  });

  it("D-194: un link del otro que todavía no se bajó se baja en el que queda", () => {
    const kept = { externalLinks: ["https://we.tl/a"], linksFetchedAt: new Date(), linksNote: "El link venció" };
    expect(mergedLinks(kept, { externalLinks: ["https://we.tl/b"], linksFetchedAt: null, linksNote: null })).toEqual({
      externalLinks: ["https://we.tl/a", "https://we.tl/b"],
      linksFetchedAt: null,
      linksNote: null,
    });
  });

  it("D-194: si ya se bajó, sus archivos vienen con el pedido y su aviso se suma", () => {
    const kept = { externalLinks: ["https://we.tl/a"], linksFetchedAt: new Date(), linksNote: "El link venció" };
    const joined = { externalLinks: ["https://we.tl/a", "https://we.tl/b"], linksFetchedAt: new Date(), linksNote: "Drive pide permiso" };
    expect(mergedLinks(kept, joined)).toEqual({ externalLinks: ["https://we.tl/a", "https://we.tl/b"], linksFetchedAt: kept.linksFetchedAt, linksNote: "El link venció · Drive pide permiso" });
  });
});
