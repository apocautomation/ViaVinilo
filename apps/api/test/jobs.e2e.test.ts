import type { AddressInfo } from "node:net";
import type { INestApplication } from "@nestjs/common";
import type { JobStatus, PrismaClient, Sector } from "@prisma/client";
import request from "supertest";
import { DEFAULT_SECTOR_SEQUENCES } from "@viavinilo/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FILE_ERROR_REASONS, MACHINES, buildSectors } from "../prisma/seed-data";
import { startTestDb } from "./test-db";

let app: INestApplication;
let prisma: PrismaClient;
let stopDb: () => Promise<void>;
let baseUrl: string;
const tokens = { owner: "", attention: "", production: "", latex: "", granFormato: "", chile: "", sanJuan: "" };
const sectors: Record<string, Sector> = {};
let customerId: string;
let reasonId: string;

const http = (role: keyof typeof tokens) => ({
  get: (url: string) => request(app.getHttpServer()).get(url).set("Authorization", `Bearer ${tokens[role]}`),
  post: (url: string, body?: object) =>
    request(app.getHttpServer()).post(url).set("Authorization", `Bearer ${tokens[role]}`).send(body),
  delete: (url: string, body: object) =>
    request(app.getHttpServer()).delete(url).set("Authorization", `Bearer ${tokens[role]}`).send(body),
  patch: (url: string, body: object) =>
    request(app.getHttpServer()).patch(url).set("Authorization", `Bearer ${tokens[role]}`).send(body),
  put: (url: string, body: object) => request(app.getHttpServer()).put(url).set("Authorization", `Bearer ${tokens[role]}`).send(body),
});

let seq = 0;
async function newJob(sector = "DTF", extra: { status?: JobStatus; depositRequired?: boolean; materialProductId?: string; urgent?: boolean } = {}) {
  return prisma.jobOrder.create({
    data: {
      customerId,
      sectorId: sectors[sector]!.id,
      status: extra.status ?? "RECEIVED",
      source: "EMAIL",
      sourceMessageId: `<job-${++seq}@test>`,
      description: `Trabajo ${seq}`,
      depositRequired: extra.depositRequired ?? false,
      materialProductId: extra.materialProductId,
      urgent: extra.urgent ?? false,
    },
  });
}

/** Un pedido de DTF Textil listo para cotizar: en el paso anterior a "Cotizado" (D-168: preparado). */
function quotableJob(extra: { depositRequired?: boolean } = {}) {
  const seq = DEFAULT_SECTOR_SEQUENCES.DTF;
  return newJob("DTF", { status: seq[seq.indexOf("QUOTED") - 1], ...extra });
}

beforeAll(async () => {
  const db = await startTestDb();
  stopDb = db.stop;
  process.env.DATABASE_URL = db.url;
  process.env.JWT_SECRET = "secreto-de-prueba-de-al-menos-32-caracteres";
  process.env.BOARD_POLL_MS = "150";

  const { NestFactory } = await import("@nestjs/core");
  const { JwtService } = await import("@nestjs/jwt");
  const { AppModule } = await import("../src/app.module");
  const { PrismaService } = await import("../src/prisma/prisma.service");
  app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(0, "127.0.0.1");
  baseUrl = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;
  prisma = app.get(PrismaService);

  // Mismos datos que el seed: sectores con su secuencia, máquinas y motivos de error.
  for (const s of buildSectors("viavinilo.test")) {
    sectors[s.code] = await prisma.sector.create({
      data: { code: s.code, name: s.name, inboxEmail: s.inboxEmail, stages: { create: s.stages } },
    });
  }
  // D-082: los sub-servicios cuelgan de su tablero, igual que en el seed.
  for (const s of buildSectors("viavinilo.test")) {
    if (s.parent) await prisma.sector.update({ where: { code: s.code }, data: { parentId: sectors[s.parent]!.id } });
  }
  for (const m of MACHINES) {
    await prisma.machine.create({
      data: { name: m.name, sectors: { create: m.sectors.map((c) => ({ sectorId: sectors[c]!.id })) } },
    });
  }
  await prisma.fileErrorReason.createMany({ data: FILE_ERROR_REASONS, skipDuplicates: true });
  reasonId = (await prisma.fileErrorReason.findUniqueOrThrow({ where: { code: "LOW_RESOLUTION" } })).id;

  const owner = await prisma.user.create({ data: { email: "duenio@vv.test", name: "Dueño", roles: ["OWNER"] } });
  const attention = await prisma.user.create({ data: { email: "asesor@vv.test", name: "Asesor", roles: ["ATTENTION"] } });
  const production = await prisma.user.create({
    data: { email: "dtf@vv.test", name: "Impresor DTF", roles: ["PRODUCTION"], sectors: { create: { sectorId: sectors.DTF!.id } } },
  });
  const latex = await prisma.user.create({
    data: { email: "latex@vv.test", name: "Impresor Látex", roles: ["PRODUCTION"], sectors: { create: { sectorId: sectors.LATEX!.id } } },
  });
  const granFormato = await prisma.user.create({
    data: { email: "gf@vv.test", name: "Encargado Gran Formato", roles: ["PRODUCTION"], sectors: { create: { sectorId: sectors.GRAN_FORMATO!.id } } },
  });
  const chile = await prisma.user.create({ data: { email: "chile@vv.test", name: "Sucursal Chile", roles: ["BRANCH"], branch: "chile" } });
  const sanJuan = await prisma.user.create({ data: { email: "sanjuan@vv.test", name: "Sucursal San Juan", roles: ["BRANCH"], branch: "san-juan" } });
  const jwt = app.get(JwtService);
  tokens.chile = await jwt.signAsync({ sub: chile.id });
  tokens.sanJuan = await jwt.signAsync({ sub: sanJuan.id });
  tokens.latex = await jwt.signAsync({ sub: latex.id });
  tokens.granFormato = await jwt.signAsync({ sub: granFormato.id });
  tokens.owner = await jwt.signAsync({ sub: owner.id });
  tokens.attention = await jwt.signAsync({ sub: attention.id });
  tokens.production = await jwt.signAsync({ sub: production.id });

  customerId = (
    await prisma.customer.create({
      data: { status: "ACTIVE", firstName: "Juan", lastName: "Pérez", searchText: "juan perez", dni: "30123456" },
    })
  ).id;
});

afterAll(async () => {
  await app?.close();
  await stopDb?.();
});

describe("tablero de producción (E1.4)", () => {
  it("muestra las columnas de la secuencia del sector, con 'Archivo con error' después de 'Archivo recibido'", async () => {
    const res = await http("production").get("/jobs/board?sector=DTF");
    expect(res.status).toBe(200);
    expect(res.body.columns.map((c: { key: string }) => c.key)).toEqual([
      "RECEIVED", "FILE_ERROR", "DOWNLOADED", "PREPARED", "QUOTED", "AWAITING_DEPOSIT", "DEPOSIT_RECEIVED", "PRINTED", "READY", "DELIVERED",
    ]);
    expect(res.body.columns[0].label).toBe("Archivo recibido");
    expect(res.body.machines).toHaveLength(5);
  });

  it("D-158: un pedido sin asunto se ve en el tablero y en el detalle con el nombre de sus archivos", async () => {
    const job = await newJob();
    await prisma.jobOrder.update({
      where: { id: job.id },
      data: { description: null, files: { create: { filename: "Logo Remera Club.pdf", storageKey: "d158-board", sizeBytes: 100n, mime: "application/pdf", checksum: "x" } } },
    });
    const res = await http("production").get("/jobs/board?sector=DTF");
    const card = res.body.columns.flatMap((c: { cards: { id: string; description: string | null }[] }) => c.cards).find((c: { id: string }) => c.id === job.id);
    expect(card.description).toBe("Logo Remera Club.pdf");
    expect((await http("production").get(`/jobs/${job.id}`)).body.description).toBe("Logo Remera Club.pdf");
    await prisma.jobOrder.delete({ where: { id: job.id } });
  });

  it("D-148: un pedido urgente va primero en su columna y con la marca de urgente", async () => {
    const before = await newJob();
    const urgent = await newJob("DTF", { urgent: true });
    const res = await http("production").get("/jobs/board?sector=DTF");
    const cards = res.body.columns.find((c: { key: string }) => c.key === "RECEIVED").cards as { id: string; urgent: boolean }[];
    expect(cards[0]).toMatchObject({ id: urgent.id, urgent: true });
    expect(cards.find((c) => c.id === before.id)?.urgent).toBe(false);
    await prisma.jobOrder.deleteMany({ where: { id: { in: [before.id, urgent.id] } } });
  });

  it("D-124: un usuario de producción con pasos elegidos ve solo esas columnas y no mueve pedidos de otros pasos", async () => {
    await prisma.user.update({ where: { email: "dtf@vv.test" }, data: { stages: ["PRINTED", "READY"] } });
    const received = await newJob();
    const printed = await newJob("DTF", { status: "PRINTED" });
    const res = await http("production").get("/jobs/board?sector=DTF");
    expect(res.body.columns.map((c: { key: string }) => c.key)).toEqual(["PRINTED", "READY"]);
    const ids = res.body.columns.flatMap((c: { cards: { id: string }[] }) => c.cards.map((x) => x.id));
    expect(ids).toContain(printed.id);
    expect(ids).not.toContain(received.id);
    expect((await http("production").post(`/jobs/${received.id}/transition`, { to: "QUOTED", quotedAmount: "1000" })).status).toBe(403);
    // El dueño sigue viendo todo.
    expect((await http("owner").get("/jobs/board?sector=DTF")).body.columns).toHaveLength(10);
    await prisma.user.update({ where: { email: "dtf@vv.test" }, data: { stages: [] } });
    await prisma.jobOrder.deleteMany({ where: { id: { in: [received.id, printed.id] } } });
  });

  it("ordena por llegada, no muestra altas pendientes ni canceladas, y cada tarjeta trae su próximo paso", async () => {
    const a = await newJob();
    const b = await newJob();
    await newJob("DTF", { status: "PENDING_SIGNUP" });
    await newJob("DTF", { status: "CANCELLED" });
    const res = await http("production").get("/jobs/board?sector=DTF");
    const received = res.body.columns[0].cards;
    expect(received.map((c: { id: string }) => c.id)).toEqual([a.id, b.id]);
    expect(received[0]).toMatchObject({ label: `VV-${String(a.number).padStart(6, "0")}`, next: "DOWNLOADED", other: ["FILE_ERROR", "CANCELLED"] });
    expect(received[0].customer).toMatchObject({ name: "Juan Pérez" });
    const all = res.body.columns.flatMap((c: { cards: { status: string }[] }) => c.cards.map((x) => x.status));
    expect(all).not.toContain("PENDING_SIGNUP");
    expect(all).not.toContain("CANCELLED");
  });

  it("D-017: producción solo ve el tablero de su sector; dueño y atención ven todos", async () => {
    expect((await http("production").get("/jobs/board?sector=GRAN_FORMATO")).status).toBe(403);
    expect((await http("attention").get("/jobs/board?sector=GRAN_FORMATO")).status).toBe(200);
    const visible = await http("production").get("/sectors");
    expect(visible.body.map((s: { code: string }) => s.code)).toEqual(["DTF"]);
  });

  it("busca por número de orden y por cliente sin tildes", async () => {
    const job = await newJob();
    const byNumber = await http("production").get(`/jobs/board?sector=DTF&q=VV-${String(job.number).padStart(6, "0")}`);
    expect(byNumber.body.columns[0].cards.map((c: { id: string }) => c.id)).toEqual([job.id]);
    const byName = await http("production").get("/jobs/board?sector=DTF&q=perez");
    expect(byName.body.columns[0].cards.length).toBeGreaterThan(0);
  });

  it("E1.4: marca cuántas órdenes pendientes comparten material, para imprimirlas juntas", async () => {
    const vinilo = await prisma.product.create({ data: { name: "Vinilo blanco 1,52", isPrintMedia: true } });
    const a = await newJob("CALANDRADO", { materialProductId: vinilo.id });
    await newJob("CALANDRADO", { materialProductId: vinilo.id });
    await newJob("CALANDRADO");
    const res = await http("owner").get("/jobs/board?sector=CALANDRADO&groupByMaterial=true");
    const cards = res.body.columns[0].cards;
    expect(cards.find((c: { id: string }) => c.id === a.id).sameMaterialCount).toBe(1);
    // Agrupado por material: las dos del mismo material quedan juntas y primero.
    expect(cards.slice(0, 2).every((c: { material: { id: string } | null }) => c.material?.id === vinilo.id)).toBe(true);
  });
});

describe("sub-servicios de un tablero (D-082)", () => {
  type C = { id: string; service: { code: string; name: string } | null };
  const cardsOf = (body: { columns: { cards: C[] }[] }) => body.columns.flatMap((c) => c.cards);

  it("D-082: el tablero de Gran Formato junta los pedidos de sus sub-servicios y dice de cuál es cada uno", async () => {
    const general = await newJob("GRAN_FORMATO");
    const latex = await newJob("LATEX");
    const cortes = await newJob("CORTES");
    const res = await http("owner").get("/jobs/board?sector=GRAN_FORMATO");
    expect(res.body.services.map((s: { code: string }) => s.code).sort()).toEqual(["CORTES", "ECOSOLVENTE", "LATEX", "UV_RIGIDOS", "UV_ROLLO"]);
    const cards = cardsOf(res.body);
    expect(cards.find((c) => c.id === general.id)?.service).toBeNull();
    expect(cards.find((c) => c.id === latex.id)?.service).toEqual({ code: "LATEX", name: "Látex" });
    expect(cards.find((c) => c.id === cortes.id)?.service?.name).toBe("Cortes");

    const soloLatex = await http("owner").get("/jobs/board?sector=GRAN_FORMATO&service=LATEX");
    expect(cardsOf(soloLatex.body).map((c) => c.id)).toEqual([latex.id]);
    expect((await http("owner").get("/jobs/board?sector=GRAN_FORMATO&service=DTF")).status).toBe(404);
  });

  it("D-082: en la lista de tableros no aparecen los sub-servicios sueltos", async () => {
    const res = await http("owner").get("/sectors");
    const codes = res.body.map((s: { code: string }) => s.code);
    expect(codes.sort()).toEqual(["CALANDRADO", "DTF", "DTF_UV", "GRAN_FORMATO", "SUBLIMACION", "TPU"]);
    expect(res.body.find((s: { code: string }) => s.code === "GRAN_FORMATO").services).toHaveLength(5);
  });

  it("D-017 y D-082: quien tiene Gran Formato ve sus sub-servicios; quien tiene solo Látex entra a ese tablero y ve solo lo suyo", async () => {
    const latex = await newJob("LATEX");
    const cortes = await newJob("CORTES");
    const all = cardsOf((await http("granFormato").get("/jobs/board?sector=GRAN_FORMATO")).body).map((c) => c.id);
    expect(all).toEqual(expect.arrayContaining([latex.id, cortes.id]));

    const visible = await http("latex").get("/sectors");
    expect(visible.body.map((s: { code: string }) => s.code)).toEqual(["GRAN_FORMATO"]);
    expect(visible.body[0].services).toEqual([{ code: "LATEX", name: "Látex" }]);
    const mine = await http("latex").get("/jobs/board?sector=GRAN_FORMATO");
    const ids = cardsOf(mine.body).map((c) => c.id);
    expect(ids).toContain(latex.id);
    expect(ids).not.toContain(cortes.id);
    expect((await http("latex").post(`/jobs/${cortes.id}/transition`, { to: "QUOTED", quotedAmount: "1000" })).status).toBe(403);
    expect((await http("latex").get("/jobs/board?sector=DTF")).status).toBe(403);
  });

  it("D-082: un pedido se puede pasar a otro sub-servicio del mismo tablero, no a otro tablero; queda auditado", async () => {
    const job = await newJob("GRAN_FORMATO");
    const detail = await http("owner").get(`/jobs/${job.id}`);
    expect(detail.body.services.map((s: { code: string }) => s.code)).toContain("ECOSOLVENTE");

    const moved = await http("granFormato").patch(`/jobs/${job.id}/service`, { sector: "ECOSOLVENTE" });
    expect(moved.status).toBe(200);
    expect(moved.body.service).toEqual({ code: "ECOSOLVENTE", name: "Ecosolvente" });
    const audit = await prisma.auditLog.findFirst({ where: { entityId: job.id, action: "service" } });
    expect(audit?.after).toEqual({ sector: "ECOSOLVENTE" });

    const otro = await http("owner").patch(`/jobs/${job.id}/service`, { sector: "DTF" });
    expect(otro.status).toBe(400);
    expect(otro.body.message).toBe("Ese servicio no es de este tablero");
    // De vuelta al tablero general.
    expect((await http("owner").patch(`/jobs/${job.id}/service`, { sector: "GRAN_FORMATO" })).body.service).toBeNull();
  });
});

describe("pedido que no va en este tablero (D-165)", () => {
  const codes = (refs: { code: string }[]) => refs.map((r) => r.code);
  const moveBoard = (id: string, sector: string, who: Parameters<typeof http>[0] = "production") => http(who).patch(`/jobs/${id}/board`, { sector });
  const order = (id: string) => prisma.jobOrder.findUniqueOrThrow({ where: { id }, include: { sector: true } });

  it("D-165: quien recibe el archivo en el mail equivocado lo pasa al tablero que va, aunque no sea suyo; queda en el historial y en la auditoría", async () => {
    const job = await newJob("DTF");
    const detail = await http("production").get(`/jobs/${job.id}`);
    expect(codes(detail.body.boards)).toContain("DTF_UV");
    expect(codes(detail.body.boards)).not.toContain("DTF");
    // Solo tableros: el sub-servicio se elige después, en el tablero nuevo.
    expect(codes(detail.body.boards)).not.toContain("LATEX");

    // El impresor de DTF Textil no tiene DTF UV y lo pasa igual.
    const res = await moveBoard(job.id, "DTF_UV");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, sector: { code: "DTF_UV", name: "DTF UV" } });
    expect(await order(job.id)).toMatchObject({ status: "RECEIVED", sector: { code: "DTF_UV" } });
    const event = await prisma.jobEvent.findFirstOrThrow({ where: { jobId: job.id, note: { startsWith: "No iba" } } });
    expect(event).toMatchObject({ fromStatus: "RECEIVED", toStatus: "RECEIVED", notifiedCustomer: true, note: "No iba en DTF Textil: pasado a DTF UV" });
    expect(await prisma.auditLog.findFirst({ where: { entityId: job.id, action: "board" } })).toMatchObject({ before: { sector: "DTF" }, after: { sector: "DTF_UV" } });
    // Ya no es de su tablero.
    expect((await http("production").get(`/jobs/${job.id}`)).status).toBe(403);
  });

  it("D-168: descargado o preparado vuelve a 'Archivo recibido' en el tablero nuevo", async () => {
    const job = await quotableJob();
    expect((await moveBoard(job.id, "DTF_UV")).status).toBe(200);
    expect(await order(job.id)).toMatchObject({ status: "RECEIVED", sector: { code: "DTF_UV" } });
  });

  it("D-165: con archivo con error vuelve a 'Archivo recibido' para controlarlo en el tablero nuevo; la app no muestra la nota como error", async () => {
    const job = await newJob("DTF", { status: "FILE_ERROR" });
    await prisma.jobEvent.create({ data: { jobId: job.id, fromStatus: "RECEIVED", toStatus: "FILE_ERROR", reasonId } });
    expect((await moveBoard(job.id, "DTF_UV")).status).toBe(200);
    expect(await order(job.id)).toMatchObject({ status: "RECEIVED", fileCheck: null });
    const events = await prisma.jobEvent.findMany({ where: { jobId: job.id }, orderBy: { createdAt: "asc" } });
    expect(events.at(-1)).toMatchObject({ fromStatus: "FILE_ERROR", toStatus: "RECEIVED", reasonId: null });
  });

  it("D-165: conserva la máquina si también trabaja en el tablero nuevo; con alta pendiente también se pasa", async () => {
    const machine = await prisma.machine.findFirstOrThrow({ where: { sectors: { some: { sectorId: sectors.DTF_UV!.id } } } });
    const job = await prisma.jobOrder.update({ where: { id: (await newJob("DTF")).id }, data: { machineId: machine.id } });
    await moveBoard(job.id, "DTF_UV");
    expect((await order(job.id)).machineId).toBe(machine.id);
    const pending = await newJob("DTF", { status: "PENDING_SIGNUP" });
    expect((await moveBoard(pending.id, "DTF_UV")).status).toBe(200);
    expect((await order(pending.id)).status).toBe("PENDING_SIGNUP");
  });

  it("D-165: ya cotizado no (el precio es del otro tablero)", async () => {
    const quoted = await newJob("DTF", { status: "QUOTED" });
    expect((await http("production").get(`/jobs/${quoted.id}`)).body.boards).toEqual([]);
    const res = await moveBoard(quoted.id, "DTF_UV");
    expect(res.status).toBe(422);
    expect(res.body.message).toBe("Solo se pasa a otro tablero antes de cotizar. Volvelo a «Archivo recibido» primero.");
  });

  it("D-165: si el cliente mandó el mismo mail a las dos casillas, avisa en vez de fallar", async () => {
    const job = await newJob("DTF");
    await prisma.jobOrder.create({ data: { customerId, sectorId: sectors.DTF_UV!.id, status: "RECEIVED", source: "EMAIL", sourceMessageId: job.sourceMessageId } });
    const res = await moveBoard(job.id, "DTF_UV");
    expect(res.status).toBe(409);
    expect(res.body.message).toBe("Ese mail ya tiene un pedido en DTF UV: eliminá este.");
  });

  it("D-165: a un sub-servicio o al mismo tablero no", async () => {
    const job = await newJob("DTF");
    expect((await moveBoard(job.id, "LATEX", "owner")).status).toBe(400);
    expect((await moveBoard(job.id, "DTF", "owner")).status).toBe(400);
  });

  it("D-165: la sucursal no lo hace ni ve la opción", async () => {
    const job = await newJob("DTF");
    expect((await moveBoard(job.id, "DTF_UV", "sanJuan")).status).toBe(403);
    expect((await http("sanJuan").get(`/jobs/${job.id}`)).body.boards).toEqual([]);
    expect((await order(job.id)).sector.code).toBe("DTF");
  });
});

describe("sucursal de retiro (D-083)", () => {
  it("D-083: el taller ve y corrige dónde retira el cliente; queda auditado", async () => {
    const job = await newJob();
    const set = await http("production").patch(`/jobs/${job.id}/pickup`, { branch: "chile" });
    expect(set.status).toBe(200);
    expect(set.body.pickupBranch).toBe("chile");
    const board = await http("production").get("/jobs/board?sector=DTF");
    const card = board.body.columns.flatMap((c: { cards: { id: string }[] }) => c.cards).find((c: { id: string }) => c.id === job.id);
    expect(card.pickupBranch).toBe("chile");
    const audit = await prisma.auditLog.findFirst({ where: { entityId: job.id, action: "pickup" } });
    expect(audit?.after).toEqual({ pickupBranch: "chile" });
    expect((await http("production").patch(`/jobs/${job.id}/pickup`, { branch: "tucuman" })).status).toBe(400);
    expect((await http("production").patch(`/jobs/${job.id}/pickup`, { branch: null })).body.pickupBranch).toBeNull();
  });
});

describe("usuario de sucursal (D-133)", () => {
  type Card = { id: string; next: string | null; other: string[] };
  const cardsOf = (body: { columns: { cards: Card[] }[] }) => body.columns.flatMap((c) => c.cards);

  async function branchJobs() {
    const c = await prisma.customer.create({ data: { status: "ACTIVE", firstName: "Lucía", lastName: "Sucursal", searchText: "lucia sucursal" } });
    const mk = (sector: string, pickupBranch: string | null) =>
      prisma.jobOrder.create({ data: { customerId: c.id, sectorId: sectors[sector]!.id, status: "RECEIVED", source: "EMAIL", sourceMessageId: `<br-${++seq}@test>`, pickupBranch, externalLinks: ["https://wetransfer.test/x"] } });
    return { customerId: c.id, dtfRaro: await mk("DTF", "otra"), dtfSinElegir: await mk("DTF", null), dtfEnChile: await mk("DTF", "chile"), latexEnSanJuan: await mk("LATEX", "san-juan"), latexSinElegir: await mk("LATEX", null) };
  }

  it("D-133: cada sucursal ve en los tableros solo los pedidos que se retiran ahí; sin elección, donde se produce", async () => {
    const j = await branchJobs();
    const sanJuanDtf = cardsOf((await http("sanJuan").get("/jobs/board?sector=DTF")).body).map((c) => c.id);
    expect(sanJuanDtf).toContain(j.dtfSinElegir.id);
    expect(sanJuanDtf).not.toContain(j.dtfEnChile.id);
    const chileDtf = cardsOf((await http("chile").get("/jobs/board?sector=DTF")).body).map((c) => c.id);
    expect(chileDtf).toContain(j.dtfEnChile.id);
    expect(chileDtf).not.toContain(j.dtfSinElegir.id);
    // D-187: sin el permiso de ver las dos, pedirlo no cambia nada.
    expect(cardsOf((await http("chile").get("/jobs/board?sector=DTF&bothBranches=true")).body).map((c) => c.id)).not.toContain(j.dtfSinElegir.id);
    // Una sucursal que no existe cuenta como sin elegir: DTF es de San Juan.
    expect(sanJuanDtf).toContain(j.dtfRaro.id);
    expect(chileDtf).not.toContain(j.dtfRaro.id);
    const chileGf = cardsOf((await http("chile").get("/jobs/board?sector=GRAN_FORMATO")).body).map((c) => c.id);
    expect(chileGf).toContain(j.latexSinElegir.id);
    expect(chileGf).not.toContain(j.latexEnSanJuan.id);
    // El dueño ve las dos.
    const ownerDtf = cardsOf((await http("owner").get("/jobs/board?sector=DTF")).body).map((c) => c.id);
    expect(ownerDtf).toEqual(expect.arrayContaining([j.dtfSinElegir.id, j.dtfEnChile.id]));
  });

  it("D-186, D-187: con permiso, la sucursal abre los pedidos de la otra; en el tablero los ve solo con «Ver las dos sucursales»", async () => {
    const j = await branchJobs();
    const chileUser = await prisma.user.findUniqueOrThrow({ where: { email: "chile@vv.test" } });
    await prisma.user.update({ where: { id: chileUser.id }, data: { seesBothBranches: true } });
    try {
      const own = cardsOf((await http("chile").get("/jobs/board?sector=DTF")).body).map((c) => c.id);
      expect(own).toContain(j.dtfEnChile.id);
      expect(own).not.toContain(j.dtfSinElegir.id);
      const dtf = cardsOf((await http("chile").get("/jobs/board?sector=DTF&bothBranches=true")).body).map((c) => c.id);
      expect(dtf).toEqual(expect.arrayContaining([j.dtfSinElegir.id, j.dtfEnChile.id]));
      const other = await http("chile").get(`/jobs/${j.dtfSinElegir.id}`);
      expect(other.status).toBe(200);
      expect(other.body).toMatchObject({ readOnly: true, externalLinks: [] });
      const byCustomer = await http("chile").get("/jobs/by-customer?search=lucia sucursal");
      const mine = byCustomer.body.customers.find((g: { customer: { id: string } }) => g.customer.id === j.customerId);
      expect(mine.jobs.map((x: { id: string }) => x.id)).toEqual(expect.arrayContaining([j.latexEnSanJuan.id, j.dtfSinElegir.id]));
    } finally {
      await prisma.user.update({ where: { id: chileUser.id }, data: { seesBothBranches: false } });
    }
  });

  it("D-133: la sucursal consulta el pedido sin acciones; el de la otra sucursal no lo abre", async () => {
    const j = await branchJobs();
    const own = await http("chile").get(`/jobs/${j.dtfEnChile.id}`);
    expect(own.status).toBe(200);
    expect(own.body).toMatchObject({ next: null, other: [], externalLinks: [] });
    expect((await http("owner").get(`/jobs/${j.dtfEnChile.id}`)).body.externalLinks).toEqual(["https://wetransfer.test/x"]);
    expect(cardsOf((await http("chile").get("/jobs/board?sector=DTF")).body).every((c) => c.next === null && c.other.length === 0)).toBe(true);
    // El de la otra sucursal no se encuentra, con la misma regla que el tablero.
    expect((await http("chile").get(`/jobs/${j.dtfSinElegir.id}`)).status).toBe(404);
    expect(own.body.readOnly).toBe(true);
    expect((await http("chile").get("/jobs/board?sector=DTF")).body.readOnly).toBe(true);
    expect((await http("owner").get("/jobs/board?sector=DTF")).body.readOnly).toBe(false);
  });

  it("D-133: trabajos por cliente muestra solo los de su sucursal", async () => {
    const j = await branchJobs();
    const res = await http("sanJuan").get("/jobs/by-customer?search=lucia sucursal");
    const mine = res.body.customers.find((g: { customer: { id: string } }) => g.customer.id === j.customerId);
    const ids = mine.jobs.map((x: { id: string }) => x.id);
    expect(ids.sort()).toEqual([j.dtfRaro.id, j.dtfSinElegir.id, j.latexEnSanJuan.id].sort());
  });

  it("D-133, D-194: la sucursal no cotiza un archivo sin preparar ni cambia datos del pedido, no descarga archivos y no entra a otras pantallas", async () => {
    const j = await branchJobs();
    const id = j.dtfEnChile.id;
    expect((await http("chile").post(`/jobs/${id}/transition`, { to: "QUOTED", quotedAmount: "1000" })).status).toBe(403);
    expect((await http("chile").patch(`/jobs/${id}/pickup`, { branch: "san-juan" })).status).toBe(403);
    expect((await http("chile").patch(`/jobs/${id}/measure`, { measure: "1 x 1" })).status).toBe(403);
    expect((await http("chile").get(`/jobs/${id}/files/x`)).status).toBe(403);
    // D-203: a la lista y a las fichas de clientes ya entra; a las altas para unir, no.
    for (const url of ["/jobs/summary", "/jobs", "/conversations", "/customers/pending-matches", "/admin/users", "/notifications"]) {
      expect((await http("chile").get(url)).status, url).toBe(403);
    }
    const me = await http("chile").get("/auth/me");
    expect(me.body).toMatchObject({ roles: ["BRANCH"], branch: "chile" });
    expect((await http("chile").get("/sectors")).status).toBe(200);
    expect((await prisma.jobOrder.findUniqueOrThrow({ where: { id } })).status).toBe("RECEIVED");
  });
});

describe("la sucursal entrega los pedidos (D-164)", () => {
  type Card = { id: string; next: string | null; other: string[]; previous: { status: string } | null };
  const cardOf = async (id: string) =>
    ((await http("sanJuan").get("/jobs/board?sector=DTF")).body.columns as { cards: Card[] }[]).flatMap((c) => c.cards).find((c) => c.id === id);
  // Cancelar pide el motivo: sin él daría 400 antes de llegar al permiso.
  const move = (id: string, to: string, extra: object = {}) =>
    http("sanJuan").post(`/jobs/${id}/transition`, { to, ...(to === "CANCELLED" ? { note: "No lo quiere" } : {}), ...extra });

  it("D-164: de Impreso la pasa a listo para retirar y a Entregado, y puede volver esos pasos", async () => {
    const job = await newJob("DTF", { status: "PRINTED" });
    expect(await cardOf(job.id)).toMatchObject({ next: "READY", other: [], previous: null });

    const ready = await move(job.id, "READY");
    expect(ready.status).toBe(200);
    expect(ready.body).toMatchObject({ status: "READY", next: "DELIVERED", other: [], previous: { status: "PRINTED" }, readOnly: true });
    expect((await move(job.id, "DELIVERED")).body.status).toBe("DELIVERED");
    expect((await prisma.jobOrder.findUniqueOrThrow({ where: { id: job.id } })).deliveredAt).not.toBeNull();
    const events = await prisma.jobEvent.findMany({ where: { jobId: job.id }, include: { user: true } });
    expect(events.map((e) => e.user?.name)).toEqual(["Sucursal San Juan", "Sucursal San Juan"]);

    expect((await http("sanJuan").post(`/jobs/${job.id}/step-back`, {})).body.status).toBe("READY");
    expect((await http("sanJuan").post(`/jobs/${job.id}/step-back`, {})).body.status).toBe("PRINTED");
    expect((await http("sanJuan").post(`/jobs/${job.id}/step-back`, {})).status).toBe(403);
  });

  it("D-194: ventas cotiza el archivo preparado y puede volver la cotización", async () => {
    const job = await newJob("DTF", { status: "PREPARED" });
    expect(await cardOf(job.id)).toMatchObject({ next: "QUOTED", other: [] });
    const quoted = await move(job.id, "QUOTED", { quotedAmount: "15000", depositAmount: null });
    expect(quoted.status).toBe(200);
    expect(quoted.body).toMatchObject({ status: "QUOTED", quotedAmount: "15000", next: null, previous: { status: "PREPARED" } });
    const event = await prisma.jobEvent.findFirstOrThrow({ where: { jobId: job.id, toStatus: "QUOTED" }, include: { user: true } });
    expect(event.user?.name).toBe("Sucursal San Juan");
    expect((await http("sanJuan").post(`/jobs/${job.id}/step-back`, {})).body.status).toBe("PREPARED");
  });

  it("D-196: ventas carga la medida real al cotizar; queda auditada y manda sobre la del mail", async () => {
    const job = await newJob("DTF", { status: "PREPARED" });
    const quoted = await move(job.id, "QUOTED", { quotedAmount: "8270", measure: "  58 x 120 cm " });
    expect(quoted.status).toBe(200);
    expect(quoted.body).toMatchObject({ status: "QUOTED", measure: "58 x 120 cm" });
    const row = await prisma.jobOrder.findUniqueOrThrow({ where: { id: job.id } });
    expect(row.requestedSpecs).toMatchObject({ measureEdited: true });
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { entityId: job.id, action: "measure" } });
    expect(audit.after).toEqual({ measure: "58 x 120 cm" });
    // Vacía no borra la que estaba.
    await http("sanJuan").post(`/jobs/${job.id}/step-back`, {});
    expect((await move(job.id, "QUOTED", { quotedAmount: "8270", measure: "" })).body.measure).toBe("58 x 120 cm");
  });

  it("D-164: lo del taller no lo mueve (cotizar, imprimir, cancelar) y el pedido de la otra sucursal no lo toca", async () => {
    const received = await newJob("DTF");
    expect((await move(received.id, "QUOTED")).status).toBe(403);
    expect((await move(received.id, "CANCELLED")).status).toBe(403);
    const ready = await newJob("DTF", { status: "READY" });
    expect((await move(ready.id, "CANCELLED")).status).toBe(403);
    // Sin "Impreso" antes (Sublimación) o con calandra en el medio, "listo para retirar" es del taller.
    // Los dos se producen en Av. Chile.
    const chileMove = async (sector: string, status: JobStatus) =>
      (await http("chile").post(`/jobs/${(await newJob(sector, { status })).id}/transition`, { to: "READY" })).status;
    expect(await chileMove("SUBLIMACION", "QUOTED")).toBe(403);
    expect(await chileMove("CALANDRADO", "CALENDERING")).toBe(403);
    // Con un paso suyo tampoco puede forzar nada.
    expect((await move((await newJob("DTF", { status: "PRINTED" })).id, "READY", { force: true })).status).toBe(403);
    expect((await http("chile").post(`/jobs/${ready.id}/transition`, { to: "DELIVERED" })).status).toBe(404);
    expect((await http("chile").post(`/jobs/${ready.id}/step-back`, {})).status).toBe(404);
    expect((await prisma.jobOrder.findUniqueOrThrow({ where: { id: ready.id } })).status).toBe("READY");
  });
});

describe("historial de entregados (D-184)", () => {
  const DAY = 86_400_000;
  const boardIds = async () =>
    (await http("owner").get("/jobs/board?sector=DTF")).body.columns.flatMap((c: { cards: { id: string }[] }) => c.cards.map((x) => x.id));
  const setDays = (days: number) => http("owner").put("/settings/delivered-days", { days });

  it("D-184: el tablero muestra los entregados de los últimos días configurados (10 si no se tocó)", async () => {
    const c = await prisma.customer.create({ data: { status: "ACTIVE", firstName: "Elsa", lastName: "Vidal", searchText: "elsa vidal" } });
    const mk = (daysAgo: number) =>
      prisma.jobOrder.create({ data: { customerId: c.id, sectorId: sectors.DTF!.id, status: "DELIVERED", deliveredAt: new Date(Date.now() - daysAgo * DAY), source: "EMAIL", sourceMessageId: `<dh-${++seq}@test>` } });
    const fiveDays = await mk(5);
    const twentyDays = await mk(20);
    expect((await http("owner").get("/settings/delivered-days")).body).toEqual({ days: 10 });
    let ids = await boardIds();
    expect(ids).toContain(fiveDays.id);
    expect(ids).not.toContain(twentyDays.id);

    expect((await setDays(1)).status).toBe(200);
    expect(await boardIds()).not.toContain(fiveDays.id);
    await setDays(30);
    ids = await boardIds();
    expect(ids).toContain(twentyDays.id);

    // Al buscar al cliente en Trabajos por cliente aparecen sus entregados, sin contarlos como en curso.
    const res = await http("owner").get("/jobs/by-customer?search=elsa vidal");
    expect(res.body.deliveredDays).toBe(30);
    expect(res.body.customers[0]).toMatchObject({ total: 0, ready: 0 });
    expect(res.body.customers[0].jobs.map((j: { id: string }) => j.id)).toEqual([fiveDays.id, twentyDays.id]);
    // Sin buscar, solo lo que está en curso.
    const all = await http("owner").get("/jobs/by-customer?pageSize=100");
    expect(all.body.customers.map((g: { customer: { id: string } }) => g.customer.id)).not.toContain(c.id);
    await setDays(10);
  });

  it("D-206: los archivos se guardan 15 días; solo el dueño lo cambia, entre 5 y 60, y queda auditado", async () => {
    expect((await http("owner").get("/settings/file-retention")).body).toEqual({ days: 15 });
    expect((await http("production").put("/settings/file-retention", { days: 7 })).status).toBe(403);
    for (const days of [4, 61]) expect((await http("owner").put("/settings/file-retention", { days })).status, String(days)).toBe(400);
    expect((await http("owner").put("/settings/file-retention", { days: 7 })).body).toEqual({ days: 7 });
    expect(await prisma.auditLog.findFirst({ where: { entityId: "file-retention-days" } })).toMatchObject({ before: { days: 15 }, after: { days: 7 } });
  });

  it("D-184: solo el dueño cambia los días, entre 1 y 30, y queda auditado", async () => {
    expect((await http("production").put("/settings/delivered-days", { days: 15 })).status).toBe(403);
    expect((await setDays(0)).status).toBe(400);
    expect((await setDays(31)).status).toBe(400);
    expect((await setDays(15)).status).toBe(200);
    expect(await prisma.auditLog.findFirst({ where: { entityId: "delivered-days", action: "update" }, orderBy: { createdAt: "desc" } })).toMatchObject({ after: { days: 15 } });
    await setDays(10);
  });
});

describe("trabajos por cliente (D-084)", () => {
  type G = { customer: { id: string; name: string }; total: number; ready: number; boards: string[]; quotedTotal: string | null; jobs: { id: string; board: { code: string }; service: string | null; statusLabel: string }[] };

  it("D-182: también encuentra al cliente por su empresa, en trabajos por cliente y en el tablero", async () => {
    const c = await prisma.customer.create({ data: { status: "ACTIVE", firstName: "Rubén", lastName: "Ibarra", searchText: "ruben ibarra", businessName: "Pampa Sportwear" } });
    const job = await prisma.jobOrder.create({ data: { customerId: c.id, sectorId: sectors.DTF!.id, status: "RECEIVED", source: "EMAIL", sourceMessageId: `<bc-${++seq}@test>`, description: "Remeras" } });
    const byCustomer = await http("owner").get(`/jobs/by-customer?search=${encodeURIComponent("pampa sportwear")}`);
    expect(byCustomer.body.customers.map((g: G) => g.customer.id)).toEqual([c.id]);
    const list = await http("owner").get(`/jobs?search=${encodeURIComponent("PAMPA")}`);
    expect(list.body.items.map((j: { id: string }) => j.id)).toContain(job.id);
  });

  it("D-084: junta los pedidos en curso de un cliente de todos los sectores, con el tablero y el sub-servicio de cada uno", async () => {
    const otro = await prisma.customer.create({ data: { status: "ACTIVE", firstName: "Marta", lastName: "Quiroga", searchText: "marta quiroga" } });
    const mk = (sector: string, status: JobStatus = "RECEIVED") =>
      prisma.jobOrder.create({ data: { customerId: otro.id, sectorId: sectors[sector]!.id, status, source: "EMAIL", sourceMessageId: `<bc-${++seq}@test>`, description: `Trabajo ${seq}` } });
    const dtf = await mk("DTF", "PREPARED");
    const latex = await mk("LATEX", "READY");
    const entregado = await mk("CALANDRADO", "DELIVERED");
    await http("owner").post(`/jobs/${dtf.id}/transition`, { to: "QUOTED", quotedAmount: "20.000", depositAmount: "10.000" });

    const res = await http("owner").get("/jobs/by-customer?search=quiroga");
    expect(res.status).toBe(200);
    const g: G = res.body.customers[0];
    expect(res.body.customers).toHaveLength(1);
    expect(g.customer).toMatchObject({ id: otro.id, name: "Marta Quiroga" });
    expect(g).toMatchObject({ total: 2, ready: 1, boards: ["DTF Textil", "Gran Formato"], quotedTotal: "20000" });
    expect(g.jobs.map((j) => j.id)).not.toContain(entregado.id);
    expect(g.jobs.find((j) => j.id === latex.id)).toMatchObject({ board: { code: "GRAN_FORMATO" }, service: "Látex" });
    expect(g.jobs.find((j) => j.id === dtf.id)?.statusLabel).toBe("Esperando seña");
  });

  it("D-084 y D-017: producción ve solo los trabajos de sus sectores; se puede filtrar por sucursal de retiro", async () => {
    const otro = await prisma.customer.create({ data: { status: "ACTIVE", firstName: "Raúl", lastName: "Sosa", searchText: "raul sosa" } });
    const dtf = await prisma.jobOrder.create({ data: { customerId: otro.id, sectorId: sectors.DTF!.id, status: "RECEIVED", source: "EMAIL", sourceMessageId: `<bc-${++seq}@test>`, pickupBranch: "chile" } });
    await prisma.jobOrder.create({ data: { customerId: otro.id, sectorId: sectors.SUBLIMACION!.id, status: "RECEIVED", source: "EMAIL", sourceMessageId: `<bc-${++seq}@test>` } });
    const prod = await http("production").get("/jobs/by-customer?search=sosa");
    expect(prod.body.customers[0].jobs.map((j: { id: string }) => j.id)).toEqual([dtf.id]);
    const chile = await http("owner").get("/jobs/by-customer?pickup=chile");
    expect(chile.body.customers.map((c: G) => c.customer.id)).toContain(otro.id);
    const sanJuan = await http("owner").get("/jobs/by-customer?pickup=san-juan&search=sosa");
    expect(sanJuan.body.customers).toHaveLength(0);
  });

  it("D-085: va por páginas sin dejar clientes afuera, y filtra los que tienen trabajos en varios sectores", async () => {
    const solo = await prisma.customer.create({ data: { status: "ACTIVE", firstName: "Inés", lastName: "Lamas", searchText: "ines lamas" } });
    await prisma.jobOrder.create({ data: { customerId: solo.id, sectorId: sectors.DTF!.id, status: "RECEIVED", source: "EMAIL", sourceMessageId: `<bc-${++seq}@test>` } });
    const all = await http("owner").get("/jobs/by-customer?pageSize=100");
    const total: number = all.body.totalCustomers;
    expect(total).toBeGreaterThanOrEqual(3);
    expect(all.body.customers).toHaveLength(total);
    const seen = new Set<string>();
    for (let page = 1; page <= total; page++) {
      const res = await http("owner").get(`/jobs/by-customer?pageSize=1&page=${page}`);
      expect(res.body).toMatchObject({ page, pageSize: 1, totalCustomers: total });
      expect(res.body.customers).toHaveLength(1);
      seen.add(res.body.customers[0].customer.id);
    }
    expect(seen.size).toBe(total);
    expect((await http("owner").get(`/jobs/by-customer?pageSize=1&page=${total + 1}`)).body.customers).toHaveLength(0);

    const several = await http("owner").get("/jobs/by-customer?several=true&pageSize=100");
    expect(several.body.customers.length).toBeGreaterThan(0);
    expect(several.body.customers.every((c: G) => c.boards.length > 1)).toBe(true);
    expect(several.body.customers.map((c: G) => c.customer.id)).not.toContain(solo.id);
    expect(several.body.totalCustomers).toBeLessThan(total);
  });
});

describe("medida corregida por el taller (D-086)", () => {
  it("D-086: el taller corrige la medida pedida; se vuelve a controlar el archivo y queda auditado", async () => {
    const job = await newJob();
    await prisma.jobOrder.update({ where: { id: job.id }, data: { measure: "28x50 mts", fileCheck: { verdict: "review", detail: "x" }, requestedSpecs: { body: "28x50 mts" } } });
    const res = await http("production").patch(`/jobs/${job.id}/measure`, { measure: " 28 x 50 cm " });
    expect(res.status).toBe(200);
    expect(res.body.measure).toBe("28 x 50 cm");
    const row = await prisma.jobOrder.findUniqueOrThrow({ where: { id: job.id } });
    expect(row.fileCheck).toBeNull();
    expect(row.requestedSpecs).toMatchObject({ body: "28x50 mts", measureEdited: true });
    const audit = await prisma.auditLog.findFirst({ where: { entityId: job.id, action: "measure" } });
    expect(audit).toMatchObject({ before: { measure: "28x50 mts" }, after: { measure: "28 x 50 cm" } });
    expect((await http("production").patch(`/jobs/${job.id}/measure`, { measure: "x".repeat(81) })).status).toBe(400);
    expect((await http("latex").patch(`/jobs/${job.id}/measure`, { measure: "1 x 1 cm" })).status).toBe(403);
  });
});

describe("eliminar un pedido (D-088)", () => {
  it("D-088: solo el dueño elimina un pedido; pide el motivo, deja de verse y queda en la base con su auditoría", async () => {
    const job = await quotableJob();
    await http("owner").post(`/jobs/${job.id}/transition`, { to: "QUOTED", quotedAmount: "20.000" });
    expect((await http("production").delete(`/jobs/${job.id}`, { reason: "prueba" })).status).toBe(403);
    expect((await http("attention").delete(`/jobs/${job.id}`, { reason: "prueba" })).status).toBe(403);
    expect((await http("owner").delete(`/jobs/${job.id}`, { reason: "" })).status).toBe(400);

    const res = await http("owner").delete(`/jobs/${job.id}`, { reason: "Pedido de prueba" });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, label: `VV-${String(job.number).padStart(6, "0")}` });

    const board = await http("owner").get("/jobs/board?sector=DTF");
    const ids = board.body.columns.flatMap((c: { cards: { id: string }[] }) => c.cards.map((x) => x.id));
    expect(ids).not.toContain(job.id);
    expect((await http("owner").get(`/jobs/${job.id}`)).status).toBe(404);
    const list = await http("owner").get("/jobs?tab=ALL&pageSize=100");
    expect(list.body.items.map((j: { id: string }) => j.id)).not.toContain(job.id);
    // Borrado lógico: sigue en la base, con el historial y el motivo en la auditoría.
    const row = await prisma.jobOrder.findUniqueOrThrow({ where: { id: job.id }, include: { events: true } });
    expect(row.deletedAt).not.toBeNull();
    expect(row.events.length).toBeGreaterThan(0);
    const audit = await prisma.auditLog.findFirst({ where: { entityId: job.id, action: "delete" } });
    expect(audit).toMatchObject({ before: { status: "QUOTED", quotedAmount: "20000" }, after: { deleted: true, reason: "Pedido de prueba" } });
    // Eliminarlo dos veces no rompe nada.
    expect((await http("owner").delete(`/jobs/${job.id}`, { reason: "otra vez" })).status).toBe(404);
  });
});

describe("resumen de Inicio (D-089)", () => {
  it("D-089: separa la foto del taller de los números del período, y cuenta cada pedido en su tablero raíz", async () => {
    const before = (await http("owner").get("/jobs/summary")).body;
    const paraCotizar = await newJob("LATEX");
    const conError = await newJob("DTF", { status: "FILE_ERROR" });
    const esperaSena = await quotableJob();
    await http("owner").post(`/jobs/${esperaSena.id}/transition`, { to: "QUOTED", quotedAmount: "30.000", depositAmount: "15.000" });
    const enProduccion = await quotableJob();
    await http("owner").post(`/jobs/${enProduccion.id}/transition`, { to: "QUOTED", quotedAmount: "10.000" });
    expect(paraCotizar.id && conError.id).toBeTruthy();

    const res = await http("owner").get("/jobs/summary");
    expect(res.status).toBe(200);
    const d = res.body;
    expect(d.now.toQuote - before.now.toQuote).toBe(1);
    expect(d.now.fileError - before.now.fileError).toBe(1);
    expect(d.now.waitingDeposit - before.now.waitingDeposit).toBe(1);
    expect(d.now.inProduction - before.now.inProduction).toBe(1);
    expect(d.period.entered - before.period.entered).toBe(4);
    // Látex suma en Gran Formato, y los sub-servicios no aparecen sueltos.
    const board = (code: string, body = d) => body.perBoard.find((b: { code: string }) => b.code === code);
    expect(board("GRAN_FORMATO").toQuote - board("GRAN_FORMATO", before).toQuote).toBe(1);
    expect(board("LATEX")).toBeUndefined();
    // Totales del período: lo cotizado hoy.
    expect(d.canSeeAmounts).toBe(true);
    expect(Number(d.amounts.quoted) - Number(before.amounts.quoted)).toBe(40000);

    const soloGf = await http("owner").get("/jobs/summary?sector=GRAN_FORMATO");
    expect(soloGf.body.perBoard.map((b: { code: string }) => b.code)).toEqual(["GRAN_FORMATO"]);
    // Un período sin movimiento no trae pedidos, pero la foto del taller es la misma.
    const viejo = await http("owner").get("/jobs/summary?from=2020-01-01&to=2020-01-31");
    expect(viejo.body.period).toEqual({ entered: 0, delivered: 0 });
    expect(viejo.body.amounts).toMatchObject({ quoted: "0", delivered: "0", deposits: "0" });
    expect(viejo.body.now).toEqual(d.now);
    expect((await http("owner").get("/jobs/summary?from=2026-12-01&to=2026-11-01")).status).toBe(400);
  });

  it("D-134: Inicio se filtra por sucursal: los pedidos en curso, los del período y los totales en pesos", async () => {
    const get = async (branch?: string) => (await http("owner").get(`/jobs/summary${branch ? `?branch=${branch}` : ""}`)).body;
    const [allBefore, chileBefore, sanJuanBefore] = [await get(), await get("chile"), await get("san-juan")];
    // DTF sin elegir es de San Juan; Calandrado retirado en San Juan también; Látex sin elegir es de Av. Chile.
    const dtf = await quotableJob();
    const calandra = await prisma.jobOrder.update({ where: { id: (await newJob("CALANDRADO")).id }, data: { pickupBranch: "san-juan" } });
    await newJob("LATEX");
    await http("owner").post(`/jobs/${dtf.id}/transition`, { to: "QUOTED", quotedAmount: "7.000" });
    await http("owner").post(`/jobs/${calandra.id}/transition`, { to: "QUOTED", quotedAmount: "3.000" });

    const [all, chile, sanJuan] = [await get(), await get("chile"), await get("san-juan")];
    expect(all.period.entered - allBefore.period.entered).toBe(3);
    expect(chile.period.entered - chileBefore.period.entered).toBe(1);
    expect(sanJuan.period.entered - sanJuanBefore.period.entered).toBe(2);
    expect(chile.now.toQuote - chileBefore.now.toQuote).toBe(1);
    expect(sanJuan.now.inProduction - sanJuanBefore.now.inProduction).toBe(2);
    expect(Number(sanJuan.amounts.quoted) - Number(sanJuanBefore.amounts.quoted)).toBe(10000);
    expect(Number(chile.amounts.quoted) - Number(chileBefore.amounts.quoted)).toBe(0);
    expect((await http("owner").get("/jobs/summary?branch=tucuman")).status).toBe(400);
  });

  it("D-089: los totales en pesos y el total entregado solo los ve el dueño o quien tiene el permiso", async () => {
    const job = await quotableJob();
    await http("owner").post(`/jobs/${job.id}/transition`, { to: "QUOTED", quotedAmount: "50.000", depositAmount: "20.000" });
    for (const to of ["DEPOSIT_RECEIVED", "PRINTED", "READY", "DELIVERED"]) await http("owner").post(`/jobs/${job.id}/transition`, { to });
    const owner = (await http("owner").get("/jobs/summary")).body;
    expect(Number(owner.amounts.delivered)).toBeGreaterThanOrEqual(50000);
    expect(Number(owner.amounts.deposits)).toBeGreaterThanOrEqual(20000);
    expect(owner.period.delivered).toBeGreaterThanOrEqual(1);

    const att = (await http("attention").get("/jobs/summary")).body;
    expect(att.canSeeAmounts).toBe(false);
    expect(att.amounts).toBeNull();
    expect(att.period.delivered).toBe(owner.period.delivered);
    expect(att.conversations).not.toBeNull();

    const attention = await prisma.user.findUniqueOrThrow({ where: { email: "asesor@vv.test" } });
    await prisma.user.update({ where: { id: attention.id }, data: { canSeeBilling: true } });
    const allowed = (await http("attention").get("/jobs/summary")).body;
    expect(allowed.canSeeAmounts).toBe(true);
    expect(allowed.amounts.delivered).toBe(owner.amounts.delivered);
    await prisma.user.update({ where: { id: attention.id }, data: { canSeeBilling: false } });
  });

  it("D-089 y D-017: producción ve el resumen solo de sus sectores y sin conversaciones", async () => {
    const res = (await http("production").get("/jobs/summary")).body;
    expect(res.perBoard.map((b: { code: string }) => b.code)).toEqual(["DTF"]);
    expect(res.amounts).toBeNull();
    expect(res.conversations).toBeNull();
  });
});

describe("medida corregida en un pedido con error (D-091)", () => {
  it("D-091: si el error lo puso el control automático, corregir la medida devuelve el pedido a 'Archivo recibido' para controlarlo de nuevo, sin avisarle al cliente", async () => {
    const job = await newJob("DTF", { status: "FILE_ERROR" });
    await prisma.jobOrder.update({ where: { id: job.id }, data: { measure: "58 x 100 cm", description: "58 x 100 cm · 1 copia", fileCheck: { verdict: "error", detail: "x" } } });
    await prisma.jobEvent.create({ data: { jobId: job.id, fromStatus: "RECEIVED", toStatus: "FILE_ERROR", note: "Control automático: baja resolución" } });

    const res = await http("production").patch(`/jobs/${job.id}/measure`, { measure: "5,8 x 10 cm" });
    expect(res.body).toMatchObject({ status: "RECEIVED", measure: "5,8 x 10 cm", description: "5,8 x 10 cm · 1 copia", fileCheck: null });
    const ev = await prisma.jobEvent.findFirstOrThrow({ where: { jobId: job.id, toStatus: "RECEIVED" }, orderBy: { createdAt: "desc" } });
    expect(ev).toMatchObject({ fromStatus: "FILE_ERROR", notifiedCustomer: true });
    expect(ev.note).toContain("corrigió la medida");
  });

  it("D-091: si el error lo puso una persona, corregir la medida no mueve el pedido", async () => {
    const job = await newJob();
    await http("production").post(`/jobs/${job.id}/transition`, { to: "FILE_ERROR", reasonId });
    const res = await http("production").patch(`/jobs/${job.id}/measure`, { measure: "20 x 30 cm" });
    expect(res.body).toMatchObject({ status: "FILE_ERROR", measure: "20 x 30 cm" });
  });
});

describe("cambios de estado", () => {
  it("actualización §2.4: los pasos no se pueden saltear", async () => {
    const job = await newJob();
    const res = await http("production").post(`/jobs/${job.id}/transition`, { to: "PRINTED" });
    expect(res.status).toBe(422);
    expect(res.body.message).toBe("Los pasos no se pueden saltear: falta completar el paso anterior");
  });

  it("R-JOB-2: para cotizar hay que cargar el precio; el cambio de precio queda auditado", async () => {
    const job = await quotableJob();
    const sinPrecio = await http("production").post(`/jobs/${job.id}/transition`, { to: "QUOTED" });
    expect(sinPrecio.status).toBe(422);
    expect(sinPrecio.body.message).toBe("Para cotizar hay que cargar el precio");

    const res = await http("production").post(`/jobs/${job.id}/transition`, {
      to: "QUOTED",
      quotedAmount: "18500,50",
      estimatedReadyAt: "2026-11-20T18:00:00-03:00",
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: "QUOTED", quotedAmount: "18500.5", next: "PRINTED" });
    expect(new Date(res.body.estimatedReadyAt).toISOString()).toBe("2026-11-20T21:00:00.000Z");
    const audit = await prisma.auditLog.findFirst({ where: { entityId: job.id, action: "price" } });
    expect(audit?.after).toEqual({ quotedAmount: "18500.5" });
    expect(res.body.events.map((e: { toStatus: string }) => e.toStatus)).toEqual(["QUOTED"]);
  });

  it("R-JOB-3: bloquea Impreso sin seña cuando la orden la requiere", async () => {
    const job = await quotableJob({ depositRequired: true });
    await http("production").post(`/jobs/${job.id}/transition`, { to: "QUOTED", quotedAmount: "10000" });
    const res = await http("production").post(`/jobs/${job.id}/transition`, { to: "PRINTED" });
    expect(res.status).toBe(422);
    expect(res.body.message).toBe("Primero hay que registrar la seña");

    const deposit = await http("production").post(`/jobs/${job.id}/transition`, { to: "DEPOSIT_RECEIVED" });
    expect(deposit.body).toMatchObject({ status: "DEPOSIT_RECEIVED", next: "PRINTED" });
    const row = await prisma.jobOrder.findUniqueOrThrow({ where: { id: job.id } });
    expect(row.paymentStatus).toBe("DEPOSIT");
    expect(row.depositPaidAt).not.toBeNull();
  });

  it("D-079: la seña se pide al cotizar; el pedido queda esperando ese monto y el cambio queda auditado", async () => {
    const job = await quotableJob();
    const mayor = await http("production").post(`/jobs/${job.id}/transition`, { to: "QUOTED", quotedAmount: "20.000", depositAmount: "25.000" });
    expect(mayor.status).toBe(422);
    expect(mayor.body.message).toBe("La seña no puede ser mayor que el precio");

    const res = await http("production").post(`/jobs/${job.id}/transition`, { to: "QUOTED", quotedAmount: "20.000", depositAmount: "10.000" });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: "QUOTED", quotedAmount: "20000", depositRequired: true, depositAmount: "10000", next: "DEPOSIT_RECEIVED" });
    const audit = await prisma.auditLog.findFirst({ where: { entityId: job.id, action: "deposit" } });
    expect(audit?.after).toEqual({ depositAmount: "10000" });
    // R-JOB-3 sigue valiendo: sin la seña no se imprime.
    expect((await http("production").post(`/jobs/${job.id}/transition`, { to: "PRINTED" })).status).toBe(422);
    const board = await http("production").get("/jobs/board?sector=DTF");
    const card = board.body.columns.flatMap((c: { cards: { id: string }[] }) => c.cards).find((c: { id: string }) => c.id === job.id);
    expect(card).toMatchObject({ depositRequired: true, depositAmount: "10000" });
  });

  it("D-081: el cotizado con seña pendiente va a la columna 'Esperando seña'; sin seña queda en 'Cotizado'", async () => {
    const conSena = await quotableJob();
    const sinSena = await quotableJob();
    await http("production").post(`/jobs/${conSena.id}/transition`, { to: "QUOTED", quotedAmount: "20.000", depositAmount: "10.000" });
    await http("production").post(`/jobs/${sinSena.id}/transition`, { to: "QUOTED", quotedAmount: "20.000" });
    const ids = async (key: string) => {
      const board = await http("production").get("/jobs/board?sector=DTF");
      const col = board.body.columns.find((c: { key: string }) => c.key === key);
      return { label: col.label as string, status: col.status as string, ids: col.cards.map((c: { id: string }) => c.id) as string[] };
    };
    const waiting = await ids("AWAITING_DEPOSIT");
    expect(waiting).toMatchObject({ label: "Esperando seña", status: "QUOTED" });
    expect(waiting.ids).toContain(conSena.id);
    expect(waiting.ids).not.toContain(sinSena.id);
    expect((await ids("QUOTED")).ids).toContain(sinSena.id);
    expect((await ids("QUOTED")).ids).not.toContain(conSena.id);
    // Al registrar la seña sale de la columna.
    await http("production").post(`/jobs/${conSena.id}/transition`, { to: "DEPOSIT_RECEIVED" });
    expect((await ids("AWAITING_DEPOSIT")).ids).not.toContain(conSena.id);
    expect((await ids("DEPOSIT_RECEIVED")).ids).toContain(conSena.id);
  });

  it("D-079: cotizar sin seña deja el pedido listo para imprimir, aunque antes la pidiera", async () => {
    const job = await quotableJob({ depositRequired: true });
    const res = await http("production").post(`/jobs/${job.id}/transition`, { to: "QUOTED", quotedAmount: "20.000", depositAmount: null });
    expect(res.body).toMatchObject({ status: "QUOTED", depositRequired: false, depositAmount: null, next: "PRINTED" });
  });

  it("R-JOB-3: solo el dueño puede forzar la impresión sin seña, y queda auditado", async () => {
    const job = await quotableJob({ depositRequired: true });
    await http("production").post(`/jobs/${job.id}/transition`, { to: "QUOTED", quotedAmount: "10000" });
    const prod = await http("production").post(`/jobs/${job.id}/transition`, { to: "PRINTED", force: true });
    expect(prod.status).toBe(403);
    const owner = await http("owner").post(`/jobs/${job.id}/transition`, { to: "PRINTED", force: true, note: "Cliente de confianza" });
    expect(owner.status).toBe(200);
    expect(owner.body.status).toBe("PRINTED");
    expect(owner.body.events.at(-1).note).toBe("Sin seña (forzado por el dueño): Cliente de confianza");
    const audit = await prisma.auditLog.findFirst({ where: { entityId: job.id, action: "force_without_deposit" } });
    expect(audit).not.toBeNull();
  });

  it("archivo con error: exige motivo, queda en el historial y vuelve a 'Archivo recibido'", async () => {
    const job = await newJob();
    expect((await http("production").post(`/jobs/${job.id}/transition`, { to: "FILE_ERROR" })).status).toBe(400);
    const err = await http("production").post(`/jobs/${job.id}/transition`, { to: "FILE_ERROR", reasonId });
    expect(err.body).toMatchObject({ status: "FILE_ERROR", next: "RECEIVED" });
    expect(err.body.events.at(-1)).toMatchObject({ toStatus: "FILE_ERROR", reason: "Resolución baja", user: "Impresor DTF" });
    const back = await http("production").post(`/jobs/${job.id}/transition`, { to: "RECEIVED", note: "Lo reenvió por mail" });
    expect(back.body.status).toBe("RECEIVED");
  });

  it("D-152: recorrido completo de Sublimación sin calandra; al entregar corre la retención (D-206)", async () => {
    const job = await newJob("SUBLIMACION");
    expect((await http("owner").post(`/jobs/${job.id}/transition`, { to: "QUOTED", quotedAmount: "5000" })).status).toBe(200);
    expect((await http("owner").post(`/jobs/${job.id}/transition`, { to: "PRINTED" })).status).toBe(422);
    const steps: [string, object?][] = [["READY"], ["DELIVERED"]];
    for (const [to, extra] of steps) {
      const res = await http("owner").post(`/jobs/${job.id}/transition`, { to, ...extra });
      expect(res.status, `pasar a ${to}`).toBe(200);
    }
    const row = await prisma.jobOrder.findUniqueOrThrow({ where: { id: job.id } });
    expect(row.deliveredAt).not.toBeNull();
    const board = await http("owner").get("/jobs/board?sector=SUBLIMACION");
    const labels = board.body.columns.map((c: { label: string }) => c.label);
    expect(labels).toContain("Listo para retirar");
    expect(labels).not.toContain("En proceso de calandra");
    const delivered = board.body.columns.find((c: { status: string }) => c.status === "DELIVERED");
    expect(delivered.cards.map((c: { id: string }) => c.id)).toContain(job.id);
    const closed = await http("owner").post(`/jobs/${job.id}/transition`, { to: "CANCELLED", note: "x" });
    expect(closed.status).toBe(422);
  });

  it("cancelar exige motivo", async () => {
    const job = await newJob();
    expect((await http("attention").post(`/jobs/${job.id}/transition`, { to: "CANCELLED" })).status).toBe(400);
    const ok = await http("attention").post(`/jobs/${job.id}/transition`, { to: "CANCELLED", note: "Lo pidió el cliente" });
    expect(ok.body.status).toBe("CANCELLED");
  });

  it("dos clics a la vez sobre la misma orden: uno solo avanza", async () => {
    const job = await quotableJob();
    const [a, b] = await Promise.all([
      http("production").post(`/jobs/${job.id}/transition`, { to: "QUOTED", quotedAmount: "100" }),
      http("production").post(`/jobs/${job.id}/transition`, { to: "QUOTED", quotedAmount: "100" }),
    ]);
    expect([a.status, b.status].filter((s) => s === 200)).toHaveLength(1);
    expect(await prisma.jobEvent.count({ where: { jobId: job.id } })).toBe(1);
  });

  it("producción no puede mover órdenes de otro sector", async () => {
    const job = await newJob("GRAN_FORMATO");
    expect((await http("production").post(`/jobs/${job.id}/transition`, { to: "QUOTED", quotedAmount: "1" })).status).toBe(403);
  });
});

describe("archivo descargado y preparado (D-168)", () => {
  const advance = (id: string, to: string, extra: object = {}) => http("production").post(`/jobs/${id}/transition`, { to, ...extra });

  it("D-168: en DTF Textil se descarga y se prepara antes de cotizar; no se saltea y el error se marca igual", async () => {
    const job = await newJob();
    expect((await advance(job.id, "QUOTED", { quotedAmount: "1000" })).status).toBe(422);
    expect((await advance(job.id, "DOWNLOADED")).body).toMatchObject({ status: "DOWNLOADED", next: "PREPARED" });
    expect((await advance(job.id, "PREPARED")).body).toMatchObject({ status: "PREPARED", next: "QUOTED" });
    expect((await advance(job.id, "FILE_ERROR", { reasonId })).body.status).toBe("FILE_ERROR");
    // Con el archivo corregido vuelve a "Archivo recibido" y se descarga de nuevo.
    expect((await advance(job.id, "RECEIVED")).body.next).toBe("DOWNLOADED");
  });

  it("D-168: en el tablero cada paso es una columna y el pedido descargado se ve ahí", async () => {
    const job = await newJob("DTF", { status: "DOWNLOADED" });
    const res = await http("production").get("/jobs/board?sector=DTF");
    const col = res.body.columns.find((c: { key: string }) => c.key === "DOWNLOADED");
    expect(col.label).toBe("Archivo descargado");
    expect(col.cards.map((c: { id: string }) => c.id)).toContain(job.id);
    await prisma.jobOrder.delete({ where: { id: job.id } });
  });
});

describe("archivo ya descargado (D-193)", () => {
  it("D-193: la tarjeta marca el pedido con todos sus archivos descargados", async () => {
    const job = await newJob();
    const file = (name: string, downloadedAt: Date | null) => ({ filename: name, storageKey: `d193-${job.id}-${name}`, sizeBytes: 10n, mime: "image/png", checksum: "x", downloadedAt });
    const card = async () => {
      const res = await http("production").get("/jobs/board?sector=DTF");
      return res.body.columns.flatMap((c: { cards: { id: string }[] }) => c.cards).find((c: { id: string }) => c.id === job.id);
    };
    expect((await card()).filesDownloaded).toBe(false);

    await prisma.jobFile.createMany({ data: [{ jobId: job.id, ...file("a.png", new Date()) }, { jobId: job.id, ...file("b.png", null) }] });
    expect((await card()).filesDownloaded).toBe(false);
    await prisma.jobFile.updateMany({ where: { jobId: job.id }, data: { downloadedAt: new Date() } });
    expect((await card()).filesDownloaded).toBe(true);
    await prisma.jobOrder.delete({ where: { id: job.id } });
  });
});

describe("volver al paso anterior (D-160)", () => {
  const advance = (id: string, to: string, extra: object = {}) => http("production").post(`/jobs/${id}/transition`, { to, ...extra });
  const back = (id: string, who: Parameters<typeof http>[0] = "production") => http(who).post(`/jobs/${id}/step-back`, {});

  it("D-160: el que avanzó por error vuelve un paso, sin avisarle al cliente, y queda en el historial y la auditoría", async () => {
    const job = await quotableJob();
    await advance(job.id, "QUOTED", { quotedAmount: "1000" });
    await advance(job.id, "PRINTED");
    const ready = await advance(job.id, "READY");
    expect(ready.body.previous).toEqual({ status: "PRINTED", label: "Imprimiendo" });

    const res = await back(job.id);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: "PRINTED", next: "READY", previous: { status: "QUOTED", label: "Cotizado" } });
    const events = await prisma.jobEvent.findMany({ where: { jobId: job.id }, orderBy: { createdAt: "asc" } });
    // El aviso de "listo para retirar" que todavía no salió ya no sale; la vuelta atrás tampoco avisa.
    expect(events.find((e) => e.toStatus === "READY")?.notifiedCustomer).toBe(true);
    expect(events.at(-1)).toMatchObject({ fromStatus: "READY", toStatus: "PRINTED", notifiedCustomer: true, note: "Volvió al paso anterior" });
    expect(await prisma.auditLog.findFirst({ where: { entityId: job.id, action: "step_back" } })).toMatchObject({ before: { status: "READY" }, after: { status: "PRINTED" } });
    // Desde Cotizado se borra el precio: "Cotizar" lo vuelve a pedir.
    expect((await back(job.id)).body.status).toBe("QUOTED");
    expect((await back(job.id)).body).toMatchObject({ status: "PREPARED", quotedAmount: null });
    expect(await prisma.auditLog.findFirst({ where: { entityId: job.id, action: "step_back", before: { path: ["status"], equals: "QUOTED" } } })).toMatchObject({ before: { quotedAmount: "1000" } });
  });

  it("D-160: deshace lo que registró el paso: la seña y la entrega", async () => {
    const job = await quotableJob({ depositRequired: true });
    await advance(job.id, "QUOTED", { quotedAmount: "1000" });
    await advance(job.id, "DEPOSIT_RECEIVED");
    expect((await back(job.id)).body).toMatchObject({ status: "QUOTED", depositPaidAt: null, next: "DEPOSIT_RECEIVED" });
    expect((await prisma.jobOrder.findUniqueOrThrow({ where: { id: job.id } })).paymentStatus).toBe("PENDING");

    await advance(job.id, "DEPOSIT_RECEIVED");
    await advance(job.id, "PRINTED");
    await advance(job.id, "READY");
    await advance(job.id, "DELIVERED");
    // D-190: si el cliente lo había borrado de su app, al volver a "Listo para retirar" lo ve otra vez.
    await prisma.jobOrder.update({ where: { id: job.id }, data: { hiddenByCustomerAt: new Date() } });
    expect((await back(job.id, "owner")).body).toMatchObject({ status: "READY" });
    expect(await prisma.jobOrder.findUniqueOrThrow({ where: { id: job.id } })).toMatchObject({ deliveredAt: null, hiddenByCustomerAt: null });
  });

  it("D-160: sin paso anterior no hace nada, y producción no lo hace en un tablero ajeno", async () => {
    const job = await newJob();
    expect((await http("production").get(`/jobs/${job.id}`)).body.previous).toBeNull();
    const res = await back(job.id);
    expect(res.status).toBe(422);
    expect(res.body.message).toBe("Este pedido no tiene un paso anterior al que volver");
    const other = await newJob("GRAN_FORMATO", { status: "QUOTED" });
    expect((await back(other.id)).status).toBe(403);
  });
});

describe("precio después de cotizar (D-161)", () => {
  it("D-161: el taller corrige el precio de un pedido cotizado; queda en el historial y en la auditoría, sin avisarle al cliente", async () => {
    const job = await quotableJob({ depositRequired: true });
    await http("production").post(`/jobs/${job.id}/transition`, { to: "QUOTED", quotedAmount: "10000", depositAmount: "3000" });
    const res = await http("production").patch(`/jobs/${job.id}/price`, { amount: "10.550" });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: "QUOTED", quotedAmount: "10550", depositAmount: "3000" });
    const audits = await prisma.auditLog.findMany({ where: { entityId: job.id, action: "price" }, orderBy: { createdAt: "asc" } });
    expect(audits.at(-1)).toMatchObject({ before: { quotedAmount: "10000" }, after: { quotedAmount: "10550" } });
    expect(res.body.events.at(-1)).toMatchObject({ fromStatus: "QUOTED", toStatus: "QUOTED" });
    expect(res.body.events.at(-1).note).toMatch(/^Precio corregido: \$\s10\.000,00 → \$\s10\.550,00$/);
    const event = await prisma.jobEvent.findFirstOrThrow({ where: { jobId: job.id }, orderBy: { createdAt: "desc" } });
    expect(event.notifiedCustomer).toBe(true);
  });

  it("D-161: no corrige sin cotizar, por debajo de la seña ni en un pedido cerrado", async () => {
    const received = await newJob();
    const sinCotizar = await http("production").patch(`/jobs/${received.id}/price`, { amount: "5000" });
    expect(sinCotizar.status).toBe(422);
    expect(sinCotizar.body.message).toBe("El pedido todavía no está cotizado");

    const job = await quotableJob({ depositRequired: true });
    await http("production").post(`/jobs/${job.id}/transition`, { to: "QUOTED", quotedAmount: "10000", depositAmount: "3000" });
    const bajo = await http("production").patch(`/jobs/${job.id}/price`, { amount: "2000" });
    expect(bajo.status).toBe(422);
    expect(bajo.body.message).toBe("El precio no puede ser menor que la seña");
    expect((await http("production").patch(`/jobs/${job.id}/price`, { amount: "abc" })).status).toBe(400);

    expect((await http("sanJuan").patch(`/jobs/${job.id}/price`, { amount: "12000" })).status).toBe(403);
    expect((await http("sanJuan").patch(`/jobs/${job.id}/shipping`, { shipping: true })).status).toBe(403);
    const other = await newJob("GRAN_FORMATO", { status: "QUOTED" });
    expect((await http("production").patch(`/jobs/${other.id}/price`, { amount: "12000" })).status).toBe(403);

    const delivered = await newJob("DTF", { status: "DELIVERED" });
    await prisma.jobOrder.update({ where: { id: delivered.id }, data: { quotedAmount: "1000" } });
    expect((await http("owner").patch(`/jobs/${delivered.id}/price`, { amount: "1200" })).status).toBe(422);
  });
});

describe("pedidos para enviar (D-162)", () => {
  it("D-162: el taller marca un pedido para envío; la tarjeta lo muestra como Envío y queda auditado", async () => {
    const job = await newJob();
    const card = async () => {
      const board = await http("production").get("/jobs/board?sector=DTF");
      return board.body.columns.flatMap((c: { cards: { id: string }[] }) => c.cards).find((c: { id: string }) => c.id === job.id);
    };
    expect(await card()).toMatchObject({ shipping: false, destination: "san-juan" });
    const res = await http("production").patch(`/jobs/${job.id}/shipping`, { shipping: true });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ shipping: true, destination: "envio" });
    expect(await card()).toMatchObject({ shipping: true, destination: "envio" });
    expect(await prisma.auditLog.findFirst({ where: { entityId: job.id, action: "shipping" } })).toMatchObject({ before: { shipping: false }, after: { shipping: true } });
    expect((await http("production").patch(`/jobs/${job.id}/shipping`, { shipping: "si" })).status).toBe(400);
  });
});

describe("materiales por tablero (D-095)", () => {
  it("D-095: la tarjeta muestra el código del material; se filtra y se agrupa por material; el taller lo corrige y queda auditado", async () => {
    const glitter = await prisma.sectorVariant.create({ data: { sectorId: sectors.DTF!.id, code: "T-GLI", name: "Glitter" } });
    const reflectivo = await prisma.sectorVariant.create({ data: { sectorId: sectors.DTF!.id, code: "T-REF", name: "Reflectivo" } });
    const otroTablero = await prisma.sectorVariant.create({ data: { sectorId: sectors.CALANDRADO!.id, code: "T-JER", name: "Jersey Set" } });
    const a = await newJob();
    const b = await newJob();
    await prisma.jobOrder.update({ where: { id: a.id }, data: { variantId: glitter.id } });

    const board = await http("production").get("/jobs/board?sector=DTF");
    expect(board.body.variants.map((v: { code: string }) => v.code)).toEqual(expect.arrayContaining(["T-GLI", "T-REF"]));
    expect(board.body.variants.map((v: { code: string }) => v.code)).not.toContain("T-JER");
    const card = board.body.columns.flatMap((c: { cards: { id: string }[] }) => c.cards).find((c: { id: string }) => c.id === a.id);
    expect(card.variant).toMatchObject({ code: "T-GLI", name: "Glitter" });
    const filtered = await http("production").get("/jobs/board?sector=DTF&variant=T-GLI");
    expect(filtered.body.columns.flatMap((c: { cards: { id: string }[] }) => c.cards.map((x) => x.id))).toEqual([a.id]);
    const byCode = await http("production").get("/jobs/board?sector=DTF&q=t-gli");
    expect(byCode.body.columns.flatMap((c: { cards: { id: string }[] }) => c.cards.map((x) => x.id))).toEqual([a.id]);

    const set = await http("production").patch(`/jobs/${b.id}/variant`, { variantId: reflectivo.id });
    expect(set.body.variant).toMatchObject({ code: "T-REF" });
    expect(set.body.variants.map((v: { code: string }) => v.code)).toContain("T-GLI");
    const audit = await prisma.auditLog.findFirst({ where: { entityId: b.id, action: "variant" } });
    expect(audit).toMatchObject({ before: { variant: null }, after: { variant: "T-REF" } });
    expect((await http("production").patch(`/jobs/${b.id}/variant`, { variantId: otroTablero.id })).status).toBe(400);
    expect((await http("production").patch(`/jobs/${b.id}/variant`, { variantId: null })).body.variant).toBeNull();
  });

  it("D-109: la tarjeta y el panel muestran el código de la opción adelante del número; se busca por ese código", async () => {
    const set = await prisma.sectorVariant.create({ data: { sectorId: sectors.CALANDRADO!.id, code: "TSET", name: "Jersey Set de prueba" } });
    const job = await prisma.jobOrder.create({ data: { customerId, sectorId: sectors.CALANDRADO!.id, status: "RECEIVED", source: "API", variantId: set.id } });
    const plain = await prisma.jobOrder.create({ data: { customerId, sectorId: sectors.CALANDRADO!.id, status: "RECEIVED", source: "API" } });
    const pad = (n: number) => String(n).padStart(6, "0");

    const board = await http("owner").get("/jobs/board?sector=CALANDRADO");
    const cards = board.body.columns.flatMap((c: { cards: { id: string; code: string; label: string }[] }) => c.cards);
    expect(cards.find((c: { id: string }) => c.id === job.id)).toMatchObject({ code: `TSET-${pad(job.number)}`, label: `VV-${pad(job.number)}` });
    expect(cards.find((c: { id: string }) => c.id === plain.id)).toMatchObject({ code: `VV-${pad(plain.number)}` });

    const found = await http("owner").get(`/jobs/board?sector=CALANDRADO&q=TSET-${pad(job.number)}`);
    expect(found.body.columns.flatMap((c: { cards: { id: string }[] }) => c.cards.map((x) => x.id))).toEqual([job.id]);
    expect((await http("owner").get(`/jobs/${job.id}`)).body.code).toBe(`TSET-${pad(job.number)}`);
  });

  it("D-095: al pasar un pedido a otro sub-servicio se le quita el material del anterior", async () => {
    const lona = await prisma.sectorVariant.create({ data: { sectorId: sectors.GRAN_FORMATO!.id, code: "T-LONA", name: "Lona front" } });
    const job = await newJob("GRAN_FORMATO");
    await prisma.jobOrder.update({ where: { id: job.id }, data: { variantId: lona.id } });
    const moved = await http("owner").patch(`/jobs/${job.id}/service`, { sector: "ECOSOLVENTE" });
    expect(moved.body.variant).toBeNull();
  });

  it("D-117: en Gran Formato el mismo material de dos sub-servicios es una sola opción: un filtro, un grupo y se conserva al mover", async () => {
    const inLatex = await prisma.sectorVariant.create({ data: { sectorId: sectors.LATEX!.id, code: "TJBB", name: "Vinilo Jaspe base blanca" } });
    const inEco = await prisma.sectorVariant.create({ data: { sectorId: sectors.ECOSOLVENTE!.id, code: "TJBB", name: "Vinilo Jaspe base blanca" } });
    const latexJob = await newJob("LATEX");
    const ecoJob = await newJob("ECOSOLVENTE");
    await prisma.jobOrder.update({ where: { id: latexJob.id }, data: { variantId: inLatex.id } });
    await prisma.jobOrder.update({ where: { id: ecoJob.id }, data: { variantId: inEco.id } });

    const board = await http("owner").get("/jobs/board?sector=GRAN_FORMATO");
    expect(board.body.variants.filter((v: { code: string }) => v.code === "TJBB")).toHaveLength(1);
    const filtered = await http("owner").get("/jobs/board?sector=GRAN_FORMATO&variant=TJBB");
    const ids = filtered.body.columns.flatMap((c: { cards: { id: string }[] }) => c.cards.map((x) => x.id));
    expect(ids.sort()).toEqual([latexJob.id, ecoJob.id].sort());
    const cards = filtered.body.columns.flatMap((c: { cards: { id: string; sameMaterialCount?: number }[] }) => c.cards);
    expect(new Set(cards.map((c: { sameMaterialCount?: number }) => c.sameMaterialCount))).toEqual(new Set([1]));

    const moved = await http("owner").patch(`/jobs/${latexJob.id}/service`, { sector: "ECOSOLVENTE" });
    expect(moved.body.variant).toMatchObject({ id: inEco.id, code: "TJBB" });
  });

  it("D-118: en Gran Formato el filtro agrupa las opciones por sub-servicio, no las mezcla por su orden", async () => {
    const variant = (sector: "LATEX" | "UV_RIGIDOS", code: string, sortOrder: number) =>
      prisma.sectorVariant.create({ data: { sectorId: sectors[sector]!.id, code, name: `Opción ${code}`, sortOrder } });
    await variant("UV_RIGIDOS", "TPLA1", 1);
    await variant("LATEX", "TVIN1", 1);
    await variant("UV_RIGIDOS", "TPLA2", 2);
    await variant("LATEX", "TVIN2", 2);

    const board = await http("owner").get("/jobs/board?sector=GRAN_FORMATO");
    const codes = board.body.variants.map((v: { code: string }) => v.code).filter((c: string) => /^T(PLA|VIN)\d$/.test(c));
    expect(codes).toEqual(["TVIN1", "TVIN2", "TPLA1", "TPLA2"]);
  });
});

describe("asignación de máquina", () => {
  it("solo acepta máquinas que trabajan en el sector de la orden", async () => {
    const job = await newJob();
    const dtfMachine = await prisma.machine.findUniqueOrThrow({ where: { name: "DTF 1" } });
    const gfMachine = await prisma.machine.findUniqueOrThrow({ where: { name: "Gran Formato 1" } });
    expect((await http("production").patch(`/jobs/${job.id}/machine`, { machineId: gfMachine.id })).status).toBe(400);
    const ok = await http("production").patch(`/jobs/${job.id}/machine`, { machineId: dtfMachine.id });
    expect(ok.body.machine).toEqual({ id: dtfMachine.id, name: "DTF 1" });
    const filtered = await http("production").get(`/jobs/board?sector=DTF&machineId=${dtfMachine.id}`);
    expect(filtered.body.columns[0].cards.map((c: { id: string }) => c.id)).toEqual([job.id]);
  });
});

describe("alta aprobada (D-014)", () => {
  it("al aprobar el alta, las órdenes pendientes pasan a 'Archivo recibido' y aparecen en el tablero", async () => {
    const pending = await prisma.customer.create({
      data: {
        status: "PENDING",
        firstName: "Ana",
        lastName: "Gómez",
        searchText: "ana gomez",
        dni: "28123456",
        emails: { create: { email: "ana@nuevo.test", isPrimary: true } },
        phones: { create: { phone: "+5493875551234", isPrimary: true } },
      },
    });
    const job = await prisma.jobOrder.create({
      data: { customerId: pending.id, sectorId: sectors.DTF!.id, status: "PENDING_SIGNUP", source: "EMAIL", sourceMessageId: "<ana@test>" },
    });
    const res = await http("attention").post(`/customers/${pending.id}/approve`);
    expect(res.status).toBe(200);
    const row = await prisma.jobOrder.findUniqueOrThrow({ where: { id: job.id }, include: { events: true } });
    expect(row.status).toBe("RECEIVED");
    expect(row.events.at(-1)).toMatchObject({ fromStatus: "PENDING_SIGNUP", toStatus: "RECEIVED", note: "Alta del cliente aprobada" });
  });
});

describe("tiempo real", () => {
  it("el stream avisa cuando entra una orden nueva al sector (también las que crea el worker)", async () => {
    const ctrl = new AbortController();
    const res = await fetch(`${baseUrl}/jobs/board/stream?sector=DTF`, {
      headers: { Authorization: `Bearer ${tokens.production}` },
      signal: ctrl.signal,
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    const versions: string[] = [];
    let buffer = "";
    // Formato SSE: bloques separados por línea en blanco, con líneas "event:", "id:" y "data:".
    const readUntil = async (n: number) => {
      while (versions.length < n) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split("\n\n");
        buffer = blocks.pop() ?? "";
        for (const block of blocks) {
          const lines = block.split("\n");
          const event = lines.find((l) => l.startsWith("event: "))?.slice(7);
          const data = lines.find((l) => l.startsWith("data: "))?.slice(6);
          if (event !== "changed" || !data) continue;
          const v = JSON.parse(data).version as string;
          if (!versions.includes(v)) versions.push(v);
        }
      }
    };
    await readUntil(1);
    await newJob(); // como la crearía el worker de mails, directo en la base
    await readUntil(2);
    ctrl.abort();
    expect(versions).toHaveLength(2);
    expect(versions[1]).not.toBe(versions[0]);
  });
});

describe("listado de pedidos del ERP (Ventas → Pedidos)", () => {
  it("lista los pedidos reales por pestaña y producción solo ve los de su sector", async () => {
    const enCurso = await newJob("DTF");
    const listo = await newJob("DTF", { status: "READY" });
    const otroSector = await newJob("GRAN_FORMATO");

    const active = await http("attention").get("/jobs?tab=ACTIVE");
    expect(active.status).toBe(200);
    const ids = active.body.items.map((j: { id: string }) => j.id);
    expect(ids).toEqual(expect.arrayContaining([enCurso.id, otroSector.id]));
    expect(ids).not.toContain(listo.id);
    expect(active.body.items[0]).toHaveProperty("label");

    const ready = await http("attention").get("/jobs?tab=READY");
    expect(ready.body.items.map((j: { id: string }) => j.id)).toContain(listo.id);

    const prod = await http("production").get("/jobs?tab=ALL");
    expect(prod.body.items.every((j: { sector: { code: string } }) => j.sector.code === "DTF")).toBe(true);

    const bySector = await http("owner").get("/jobs?tab=ALL&sector=GRAN_FORMATO");
    expect(bySector.body.items.map((j: { id: string }) => j.id)).toContain(otroSector.id);
    const byNumber = await http("owner").get(`/jobs?tab=ALL&search=${otroSector.number}`);
    expect(byNumber.body.items.map((j: { id: string }) => j.id)).toContain(otroSector.id);
  });

  it("D-090: buscar un pedido por el nombre del cliente o por una letra no falla", async () => {
    const job = await newJob();
    const byName = await http("owner").get("/jobs?tab=ALL&pageSize=100&search=perez");
    expect(byName.status).toBe(200);
    expect(byName.body.items.map((j: { id: string }) => j.id)).toContain(job.id);
    expect((await http("owner").get("/jobs?tab=ACTIVE&search=a")).status).toBe(200);
    const mixed = await http("owner").get(`/jobs?tab=ALL&search=VV-${String(job.number).padStart(6, "0")}`);
    expect(mixed.body.items.map((j: { id: string }) => j.id)).toContain(job.id);
  });
});

describe("D-166: la tarjeta muestra el motivo del error y los efectos especiales", () => {
  const cardOf = async (sector: string, id: string) => {
    const res = await http("owner").get(`/jobs/board?sector=${sector}`);
    return res.body.columns.flatMap((c: { cards: { id: string }[] }) => c.cards).find((c: { id: string }) => c.id === id);
  };

  it("D-170: el motivo del error se puede escribir; sin motivo ni texto, no pasa", async () => {
    const job = await newJob("DTF", { status: "RECEIVED" });
    const none = await http("production").post(`/jobs/${job.id}/transition`, { to: "FILE_ERROR" });
    expect(none.status).toBe(400);
    const res = await http("production").post(`/jobs/${job.id}/transition`, { to: "FILE_ERROR", note: "La medida del archivo no coincide con la pedida" });
    expect(res.body.status).toBe("FILE_ERROR");
    const ev = await prisma.jobEvent.findFirstOrThrow({ where: { jobId: job.id, toStatus: "FILE_ERROR" } });
    expect(ev).toMatchObject({ reasonId: null, note: "La medida del archivo no coincide con la pedida" });
    expect((await prisma.jobOrder.findUniqueOrThrow({ where: { id: job.id } })).onHold).toBe(false);
  });
  it("D-176: el botón le vuelve a pedir el archivo corregido al cliente, con el motivo, por la app y por mail", async () => {
    const c = await prisma.customer.create({
      data: { firstName: "Ana", status: "ACTIVE", appPasswordSetAt: new Date(), emails: { create: { email: "ana@pedido.test", isPrimary: true } } },
    });
    const job = await newJob("DTF");
    await prisma.jobOrder.update({ where: { id: job.id }, data: { customerId: c.id } });
    const early = await http("production").post(`/jobs/${job.id}/ask-file`);
    expect(early.status).toBe(422);
    await http("production").post(`/jobs/${job.id}/transition`, { to: "FILE_ERROR", note: "Le falta sangrado de 3 mm" });
    const res = await http("production").post(`/jobs/${job.id}/ask-file`);
    expect(res.body).toEqual({ app: true, mail: true });
    const msg = await prisma.message.findFirstOrThrow({ where: { jobId: job.id, direction: "OUT" } });
    expect(msg).toMatchObject({ channel: "APP", authorId: expect.any(String) });
    expect(msg.body).toContain("Le falta sangrado de 3 mm");
    expect(await prisma.outboundEmail.findUniqueOrThrow({ where: { id: msg.outboundEmailId! } })).toMatchObject({ to: "ana@pedido.test", kind: "ask-file" });
    // Un solo mensaje: el de la app, con el mail adentro. Tocarlo otra vez enseguida no lo repite.
    expect((await http("production").post(`/jobs/${job.id}/ask-file`)).status).toBe(409);
    expect(await prisma.message.count({ where: { jobId: job.id, direction: "OUT" } })).toBe(1);
  });
  it("D-176: un cliente sin app ni email no recibe nada: hay que pedírselo por teléfono", async () => {
    const c = await prisma.customer.create({ data: { firstName: "Beto" } });
    const job = await newJob("DTF");
    await prisma.jobOrder.update({ where: { id: job.id }, data: { customerId: c.id } });
    await http("production").post(`/jobs/${job.id}/transition`, { to: "FILE_ERROR", reasonId });
    const res = await http("production").post(`/jobs/${job.id}/ask-file`);
    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/teléfono/);
  });
  it("D-166: en «Archivo con error» se ve el último motivo, y si es en espera, también en el detalle", async () => {
    const job = await newJob("DTF");
    await http("production").post(`/jobs/${job.id}/transition`, { to: "FILE_ERROR", reasonId });
    expect((await cardOf("DTF", job.id)).fileError).toEqual({ kind: "file", detail: "Resolución baja" });
    await http("production").post(`/jobs/${job.id}/transition`, { to: "RECEIVED" });
    const waiting = await prisma.fileErrorReason.create({ data: { code: "D166_WAIT", label: "Esperando tela del cliente", onHold: true } });
    await http("production").post(`/jobs/${job.id}/transition`, { to: "FILE_ERROR", reasonId: waiting.id });
    const hold = { kind: "hold", reason: "Esperando tela del cliente" };
    expect((await cardOf("DTF", job.id)).fileError).toEqual(hold);
    expect((await http("production").get(`/jobs/${job.id}`)).body.fileError).toEqual(hold);
    expect((await prisma.jobOrder.findUniqueOrThrow({ where: { id: job.id } })).onHold).toBe(true);
    await http("production").post(`/jobs/${job.id}/transition`, { to: "RECEIVED" });
    expect((await cardOf("DTF", job.id)).fileError).toBeNull();
  });

  it("D-166: una opción de DTF Textil que no es Normal marca la tarjeta como efecto especial", async () => {
    const normal = await prisma.sectorVariant.upsert({ where: { sectorId_code: { sectorId: sectors.DTF!.id, code: "NOR" } }, update: {}, create: { sectorId: sectors.DTF!.id, code: "NOR", name: "Normal" } });
    const dorado = await prisma.sectorVariant.upsert({ where: { sectorId_code: { sectorId: sectors.DTF!.id, code: "DOR" } }, update: {}, create: { sectorId: sectors.DTF!.id, code: "DOR", name: "Dorado" } });
    const a = await newJob("DTF");
    const b = await newJob("DTF");
    await prisma.jobOrder.update({ where: { id: a.id }, data: { variantId: dorado.id } });
    await prisma.jobOrder.update({ where: { id: b.id }, data: { variantId: normal.id } });
    expect((await cardOf("DTF", a.id)).specialEffect).toBe(true);
    expect((await cardOf("DTF", b.id)).specialEffect).toBe(false);
  });

  it("D-167: la tarjeta trae la empresa o marca del cliente", async () => {
    const job = await newJob("DTF");
    await prisma.customer.update({ where: { id: customerId }, data: { businessName: "Taller Norte" } });
    try {
      expect((await cardOf("DTF", job.id)).customer).toMatchObject({ business: "Taller Norte" });
    } finally {
      await prisma.customer.update({ where: { id: customerId }, data: { businessName: null } });
    }
  });

  it("D-174: la tarjeta marca la consulta del cliente hasta que se imprime", async () => {
    const job = await newJob("DTF", { status: "QUOTED" });
    await prisma.jobOrder.update({ where: { id: job.id }, data: { requestedSpecs: { subject: "DTF TEXTIL", body: "Te adjunto el archivo. ¿Estará para la tarde?" } } });
    expect((await cardOf("DTF", job.id)).question).toBe(true);
    await prisma.jobOrder.update({ where: { id: job.id }, data: { status: "PRINTED" } });
    expect((await cardOf("DTF", job.id)).question).toBe(false);
    await prisma.jobOrder.delete({ where: { id: job.id } });
  });
});

describe("juntar pedidos a mano (D-194)", () => {
  // Un cliente propio: los pedidos de los otros tests no entran en la lista para juntar.
  let groupCustomerId: string;
  beforeAll(async () => {
    groupCustomerId = (await prisma.customer.create({ data: { status: "ACTIVE", firstName: "Nora", lastName: "Juntas", searchText: "nora juntas" } })).id;
  });
  const mailJob = (subject: string, file: string, extra: { status?: JobStatus; urgent?: boolean; links?: string[]; pickupBranch?: "chile" } = {}) =>
    prisma.jobOrder.create({
      data: {
        customerId: groupCustomerId,
        sectorId: sectors.DTF!.id,
        status: extra.status ?? "RECEIVED",
        urgent: extra.urgent ?? false,
        pickupBranch: extra.pickupBranch ?? null,
        source: "EMAIL",
        sourceMessageId: `<grp-${++seq}@test>`,
        requestedSpecs: { subject, body: `${subject}, 58 x 100 cm`, measures: [{ widthCm: 58, heightCm: 100 }] },
        externalLinks: extra.links ?? [],
        files: { create: { filename: file, storageKey: `grp/${seq}/${file}`, sizeBytes: 10n, mime: "application/pdf", checksum: "x" } },
      },
    });
  type Target = { id: string; label: string; title: string | null; fileCount: number };
  const targetsOf = async (id: string) => (await http("owner").get(`/jobs/${id}`)).body.groupTargets as Target[];

  it("D-194: el pedido que llegó después se junta en el abierto: archivos, links, medidas y texto, y desaparece", async () => {
    const first = await mailJob("Remeras tropical", "frente.pdf", { links: ["https://we.tl/t-a"] });
    const second = await mailJob("Remeras tropical 2", "espalda.pdf", { status: "DOWNLOADED", links: ["https://we.tl/t-b"] });
    expect(await targetsOf(first.id)).toContainEqual({ id: second.id, label: expect.stringMatching(/^VV-/), createdAt: expect.any(String), title: "Remeras tropical 2", fileCount: 1 });
    expect((await targetsOf(first.id)).map((t) => t.id)).not.toContain(first.id);

    const res = await http("production").post(`/jobs/${first.id}/group`, { from: [second.id] });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, id: first.id, joined: 1 });

    const kept = await prisma.jobOrder.findUniqueOrThrow({ where: { id: first.id }, include: { files: true, events: true } });
    expect(kept.files.map((f) => f.filename).sort()).toEqual(["espalda.pdf", "frente.pdf"]);
    expect(kept.status).toBe("RECEIVED");
    expect(kept.externalLinks).toEqual(["https://we.tl/t-a", "https://we.tl/t-b"]);
    expect(kept.fileCheck).toBeNull();
    const specs = kept.requestedSpecs as { body: string; measures: unknown[]; groupedMailIds: string[] };
    expect(specs.body).toContain("Otro mail («Remeras tropical 2»): Remeras tropical 2, 58 x 100 cm");
    expect(specs.measures).toHaveLength(2);
    expect(specs.groupedMailIds).toEqual([second.sourceMessageId]);
    expect(kept.events.at(-1)).toMatchObject({ note: expect.stringMatching(/^Se juntó el VV-\d+ \(«Remeras tropical 2»\): espalda\.pdf$/), notifiedCustomer: true });

    expect((await prisma.jobOrder.findUniqueOrThrow({ where: { id: second.id } })).deletedAt).not.toBeNull();
    expect((await http("owner").get(`/jobs/${second.id}`)).status).toBe(404);
    expect(await prisma.auditLog.findFirst({ where: { entityId: second.id, action: "group" } })).toMatchObject({ after: { deleted: true, into: first.number } });
  });

  it("D-197: la sucursal junta los pedidos que ve en su tablero; los de la otra sucursal, no", async () => {
    const first = await mailJob("Buzos", "buzo-frente.pdf");
    const second = await mailJob("Buzos 2", "buzo-espalda.pdf", { status: "PREPARED" });
    const inChile = await mailJob("Buzos Chile", "buzo-chile.pdf", { pickupBranch: "chile" });
    const targets = ((await http("sanJuan").get(`/jobs/${second.id}`)).body.groupTargets as Target[]).map((t) => t.id);
    expect(targets).toContain(first.id);
    expect(targets).not.toContain(inChile.id);
    expect((await http("sanJuan").post(`/jobs/${second.id}/group`, { from: [inChile.id] })).status).toBe(409);
    expect((await http("sanJuan").post(`/jobs/${inChile.id}/group`, { from: [first.id] })).status).toBe(404);

    const res = await http("sanJuan").post(`/jobs/${first.id}/group`, { from: [second.id] });
    expect(res.status).toBe(200);
    expect((await prisma.jobOrder.findUniqueOrThrow({ where: { id: second.id } })).deletedAt).not.toBeNull();
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { entityId: second.id, action: "group" }, include: { user: true } });
    expect(audit.user?.name).toBe("Sucursal San Juan");
  });

  it("D-198: se juntan varios pedidos de una vez en el abierto, del más viejo al más nuevo", async () => {
    const kept = await mailJob("Gorras", "gorra-1.pdf");
    const second = await mailJob("Gorras 2", "gorra-2.pdf");
    const third = await mailJob("Gorras 3", "gorra-3.pdf", { status: "DOWNLOADED" });

    const res = await http("production").post(`/jobs/${kept.id}/group`, { from: [third.id, second.id] });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, id: kept.id, joined: 2 });

    const after = await prisma.jobOrder.findUniqueOrThrow({ where: { id: kept.id }, include: { files: true, events: { orderBy: { createdAt: "asc" } } } });
    expect(after.files.map((f) => f.filename).sort()).toEqual(["gorra-1.pdf", "gorra-2.pdf", "gorra-3.pdf"]);
    const specs = after.requestedSpecs as { body: string; measures: unknown[]; groupedMailIds: string[] };
    expect(specs.measures).toHaveLength(3);
    expect(specs.groupedMailIds).toEqual([second.sourceMessageId, third.sourceMessageId]);
    expect(specs.body.indexOf("«Gorras 2»")).toBeLessThan(specs.body.indexOf("«Gorras 3»"));
    expect(after.events.filter((e) => e.note?.startsWith("Se juntó el"))).toHaveLength(2);
    expect(await prisma.jobOrder.count({ where: { id: { in: [second.id, third.id] }, deletedAt: null } })).toBe(0);
    expect(await prisma.auditLog.count({ where: { entityId: { in: [second.id, third.id] }, action: "group" } })).toBe(2);
  });

  it("D-198: si uno de los elegidos ya no se puede juntar, no se junta ninguno", async () => {
    const kept = await mailJob("Bolsas", "bolsa-1.pdf");
    const ok = await mailJob("Bolsas 2", "bolsa-2.pdf");
    const quoted = await mailJob("Bolsas 3", "bolsa-3.pdf", { status: "QUOTED" });
    expect((await http("owner").post(`/jobs/${kept.id}/group`, { from: [ok.id, quoted.id] })).status).toBe(409);
    expect(await prisma.jobOrder.count({ where: { id: { in: [kept.id, ok.id, quoted.id] }, deletedAt: null } })).toBe(3);
    expect(await prisma.jobFile.count({ where: { jobId: kept.id } })).toBe(1);
  });

  it("D-194: no se junta un pedido urgente ni con uno cotizado", async () => {
    const urgent = await mailJob("Urgente", "u.pdf", { urgent: true });
    const quoted = await mailJob("Cotizado", "q.pdf", { status: "QUOTED" });
    const open = await mailJob("Abierto", "o.pdf");
    expect(await targetsOf(urgent.id)).toEqual([]);
    expect((await targetsOf(open.id)).map((t) => t.id)).not.toEqual(expect.arrayContaining([urgent.id, quoted.id]));
    expect((await http("owner").post(`/jobs/${urgent.id}/group`, { from: [open.id] })).status).toBe(422);
    expect((await http("owner").post(`/jobs/${open.id}/group`, { from: [quoted.id] })).status).toBe(409);
    expect((await http("owner").post(`/jobs/${open.id}/group`, { from: [open.id] })).status).toBe(400);
    expect((await http("owner").post(`/jobs/${open.id}/group`, { from: [] })).status).toBe(400);
    expect((await http("sanJuan").post(`/jobs/${open.id}/group`, { from: [urgent.id] })).status).toBe(409);
    expect(await prisma.jobOrder.count({ where: { id: { in: [urgent.id, quoted.id, open.id] }, deletedAt: null } })).toBe(3);
  });
});
