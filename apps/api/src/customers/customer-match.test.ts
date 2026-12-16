import { describe, expect, it } from "vitest";
import { rankMatches as rank, type MatchCandidate, type MatchEvidence } from "./customer-match";

/** Los resultados con el id del cliente, más fáciles de comparar. */
const rankMatches = (e: MatchEvidence, cs: MatchCandidate[]) =>
  rank(e, cs).map(({ candidate, ...m }) => ({ id: candidate.id, ...m }));

const evidence = (e: Partial<MatchEvidence>): MatchEvidence => ({
  name: "",
  dni: null,
  cuit: null,
  phones: [],
  emails: [],
  notes: "",
  texts: [],
  ...e,
});

let n = 0;
const candidate = (c: Partial<MatchCandidate>): MatchCandidate => ({
  id: `c${++n}`,
  customerNumber: 100 + n,
  searchText: "",
  businessName: null,
  legalName: null,
  dni: null,
  cuit: null,
  phones: [],
  emails: [],
  ...c,
});

describe("buscar el cliente real de un alta pendiente (D-195)", () => {
  it("D-195: el DNI escrito en el mail encuentra al cliente aunque el alta no tenga nombre", () => {
    const paula = candidate({ searchText: "paula rios", dni: "30111222" });
    const otra = candidate({ searchText: "paula martinez", dni: "28999111" });
    const e = evidence({
      emails: ["paulita.r@gmail.test"],
      texts: ["Paula Ríos\nDNI: 30.111.222\nRetiro en San Juan"],
    });
    expect(rankMatches(e, [otra, paula])).toEqual([
      { id: paula.id, reasons: ["DNI", "NAME_IN_MAIL"], sure: true },
    ]);
  });

  it("D-195: el CUIT del mail también vale, y del CUIT sale el DNI", () => {
    const sol = candidate({ searchText: "sol paz", dni: "33444555" });
    expect(rankMatches(evidence({ texts: ["Facturar a CUIT 27-33444555-8"] }), [sol])[0]).toMatchObject({
      id: sol.id,
      reasons: ["DNI"],
      sure: true,
    });
  });

  it("D-195: el teléfono escrito en el mail encuentra al cliente importado", () => {
    const tito = candidate({ searchText: "tito gomez", phones: ["+5493874669944"] });
    expect(rankMatches(evidence({ texts: ["Cel: 0387 15 466-9944"] }), [tito])[0]).toMatchObject({
      id: tito.id,
      reasons: ["PHONE"],
      sure: true,
    });
  });

  it("D-195: un nombre parecido («Nory» y «Nora») se sugiere, pero no alcanza para estar seguro", () => {
    const nora = candidate({ searchText: "nora lagos" });
    expect(rankMatches(evidence({ name: "nory lagos" }), [nora])).toEqual([
      { id: nora.id, reasons: ["SIMILAR_NAME"], sure: false },
    ]);
  });

  it("D-195: el mismo nombre y el N.º de cliente que dijo tener dan seguridad", () => {
    const ana = candidate({ searchText: "ana gomez", customerNumber: 1536 });
    const e = evidence({ name: "ana gomez", texts: ["Número de cliente: 001536"] });
    expect(rankMatches(e, [ana])[0]).toMatchObject({ reasons: ["NAME", "NUMBER"], sure: true });
    expect(
      rankMatches(evidence({ name: "ana gomez", notes: "Dice ser el cliente N.º 1536" }), [ana])[0]?.sure,
    ).toBe(true);
  });

  it("D-195: el mail de la misma empresa (no Gmail ni Hotmail) y el nombre de la marca en el mail", () => {
    const grafica = candidate({
      searchText: "luis sosa",
      businessName: "Gráfica Sol",
      emails: ["ventas@graficasol.test"],
    });
    expect(rankMatches(evidence({ emails: ["luis@graficasol.test"] }), [grafica])[0]).toMatchObject({
      reasons: ["DOMAIN"],
      sure: false,
    });
    expect(
      rankMatches(evidence({ emails: ["luis@graficasol.test"], texts: ["Saludos, Grafica Sol"] }), [
        grafica,
      ])[0],
    ).toMatchObject({
      reasons: ["DOMAIN", "COMPANY"],
      sure: true,
    });
    const gmail = candidate({ searchText: "eva paz", emails: ["eva@gmail.com"] });
    expect(rankMatches(evidence({ emails: ["otro@gmail.com"] }), [gmail])).toEqual([]);
  });

  it("D-195: un nombre de pila suelto, números de pedido o medidas no confunden", () => {
    const juan = candidate({
      searchText: "juan perez",
      dni: "20123456",
      phones: ["+5493875000000"],
      customerNumber: 58,
    });
    const e = evidence({ texts: ["Hola, soy Juan. Va el pedido VV-000058 de 58 x 100 cm, 2 copias"] });
    expect(rankMatches(e, [juan])).toEqual([]);
  });

  it("D-195: el nombre tiene que estar completo y seguido; las palabras del rubro sueltas no cuentan", () => {
    const sucursal = candidate({ searchText: "sucursal san juan" });
    const lopez = candidate({ searchText: "maria lopez" });
    const e = evidence({ texts: ["Soy María, retiro en la sucursal San Juan. Diseño de López Hnos."] });
    expect(rankMatches(e, [sucursal, lopez])).toEqual([]);
    expect(rankMatches(evidence({ texts: ["Nombre: López María"] }), [lopez])[0]?.reasons).toEqual([
      "NAME_IN_MAIL",
    ]);
    const pamela = candidate({ searchText: "pamela reyes" });
    expect(
      rankMatches(evidence({ texts: ["Pamela Alejandra Reyes Obregón"] }), [pamela])[0]?.reasons,
    ).toEqual(["NAME_IN_MAIL"]);
    expect(
      rankMatches(evidence({ texts: ["Pamela me pasó el diseño, retiro mañana con Reyes"] }), [pamela]),
    ).toEqual([]);
  });

  it("D-195: dos datos distintos juntos son casi seguro; uno solo, para revisar", () => {
    const sofia = candidate({ searchText: "sofia paredes", businessName: "Estampados del Valle" });
    const both = rankMatches(evidence({ texts: ["Saludos, Sofía Paredes\nEstampados del Valle"] }), [sofia]);
    expect(both[0]).toMatchObject({ reasons: ["COMPANY", "NAME_IN_MAIL"], sure: true });
    expect(rankMatches(evidence({ texts: ["Pedido de Estampados del Valle"] }), [sofia])[0]).toMatchObject({
      reasons: ["COMPANY"],
      sure: false,
    });
  });

  it("D-195: ordena por lo más seguro y devuelve como mucho cinco", () => {
    const byName = candidate({ searchText: "eva luna" });
    const byDni = candidate({ searchText: "eva sol", dni: "31222333" });
    const others = Array.from({ length: 6 }, () => candidate({ searchText: "eva luna" }));
    const ranked = rankMatches(evidence({ name: "eva luna", texts: ["DNI 31222333"] }), [
      byName,
      ...others,
      byDni,
    ]);
    expect(ranked[0]?.id).toBe(byDni.id);
    expect(ranked).toHaveLength(5);
  });
});
