import type { INestApplication } from "@nestjs/common";
import type { PrismaClient } from "@prisma/client";
import { DEFAULT_ALERT_SETTINGS, DEFAULT_BRANCH_CONTACTS } from "@viavinilo/contracts";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestDb } from "./test-db";

let app: INestApplication;
let prisma: PrismaClient;
let stopDb: () => Promise<void>;
const tokens = { owner: "", attention: "", production: "" };
let ownerId = "";
let dtfId = "";
let granId = "";

const http = () => request(app.getHttpServer());
const as = (who: keyof typeof tokens) => ({
  get: (url: string) => http().get(url).set("Authorization", `Bearer ${tokens[who]}`),
  post: (url: string, body?: object) => http().post(url).set("Authorization", `Bearer ${tokens[who]}`).send(body),
  patch: (url: string, body?: object) => http().patch(url).set("Authorization", `Bearer ${tokens[who]}`).send(body),
  put: (url: string, body?: object) => http().put(url).set("Authorization", `Bearer ${tokens[who]}`).send(body),
});

beforeAll(async () => {
  const testDb = await startTestDb();
  stopDb = testDb.stop;
  process.env.DATABASE_URL = testDb.url;
  process.env.JWT_SECRET = "secreto-de-prueba-de-al-menos-32-caracteres";
  const { NestFactory } = await import("@nestjs/core");
  const { AppModule } = await import("../src/app.module");
  const { PrismaService } = await import("../src/prisma/prisma.service");
  const { JwtService } = await import("@nestjs/jwt");
  app = await NestFactory.create(AppModule, { logger: false });
  await app.init();
  prisma = app.get(PrismaService);
  const jwt = app.get(JwtService);
  const owner = await prisma.user.create({ data: { email: "duena@viavinilo.test", name: "Dueña", roles: ["OWNER"] } });
  const attention = await prisma.user.create({ data: { email: "asesor@viavinilo.test", name: "Vero", roles: ["ATTENTION"] } });
  ownerId = owner.id;
  tokens.owner = await jwt.signAsync({ sub: owner.id });
  tokens.attention = await jwt.signAsync({ sub: attention.id });
  dtfId = (await prisma.sector.create({ data: { code: "DTF", name: "DTF" } })).id;
  granId = (await prisma.sector.create({ data: { code: "GRAN_FORMATO", name: "Gran Formato" } })).id;
});

afterAll(async () => {
  await app?.close();
  await stopDb?.();
});

describe("Configuración: usuarios, roles y tableros (D-067)", () => {
  let impresorId = "";

  it("D-067: solo el dueño entra a Configuración", async () => {
    expect((await as("attention").get("/admin/users")).status).toBe(403);
    expect((await as("owner").get("/admin/users")).status).toBe(200);
  });

  it("D-067: el dueño crea un usuario de producción con sus tableros; entra con su contraseña y ve solo esos tableros", async () => {
    const res = await as("owner").post("/admin/users", { name: "Impresor DTF", email: "Impresor@ViaVinilo.test", roles: ["PRODUCTION"], sectorIds: [dtfId], password: "tablero-dtf-2026" });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ email: "impresor@viavinilo.test", roles: ["PRODUCTION"], active: true });
    expect(res.body.sectors.map((s: { code: string }) => s.code)).toEqual(["DTF"]);
    expect(JSON.stringify(res.body)).not.toMatch(/password|tablero-dtf/i);
    impresorId = res.body.id;

    const login = await http().post("/auth/login").send({ email: "impresor@viavinilo.test", password: "tablero-dtf-2026" });
    expect(login.status).toBeLessThan(300);
    tokens.production = login.body.accessToken;
    expect((await as("production").get("/sectors")).body.map((s: { code: string }) => s.code)).toEqual(["DTF"]);
    // No se repite el email ni se acepta una contraseña corta.
    expect((await as("owner").post("/admin/users", { name: "Otro", email: "impresor@viavinilo.test", roles: ["ATTENTION"], password: "otra-clave-larga" })).status).toBe(409);
    expect((await as("owner").post("/admin/users", { name: "Otro", email: "otro@viavinilo.test", roles: ["ATTENTION"], password: "corta" })).status).toBe(400);
  });

  it("D-114: sin contraseña, la persona recibe un link por mail y crea la suya; el link sirve una vez y reenviar anula el anterior", async () => {
    const res = await as("owner").post("/admin/users", { name: "Vendedora", email: "vendedora@viavinilo.test", roles: ["ATTENTION"] });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ loginReady: false, invitePending: true, canSeeBilling: false });
    const tokenOf = async () => {
      const mail = await prisma.outboundEmail.findFirstOrThrow({ where: { to: "vendedora@viavinilo.test", kind: "staff-invite" }, orderBy: { createdAt: "desc" } });
      return /\/activar\/([\w-]+)/.exec(mail.text)![1]!;
    };
    const first = await tokenOf();
    // Hasta que crea la contraseña no puede entrar.
    expect((await http().post("/auth/login").send({ email: "vendedora@viavinilo.test", password: "cualquier-cosa-larga" })).status).toBe(401);

    // Reenviar anula el link anterior.
    expect((await as("owner").post(`/admin/users/${res.body.id}/invite`)).status).toBe(200);
    const second = await tokenOf();
    expect(second).not.toBe(first);
    expect((await http().post("/auth/activate").send({ token: first, password: "mi-clave-de-ventas" })).status).toBe(401);

    const ok = await http().post("/auth/activate").send({ token: second, password: "mi-clave-de-ventas" });
    expect(ok.status).toBe(200);
    expect(ok.body.user).toMatchObject({ email: "vendedora@viavinilo.test", roles: ["ATTENTION"] });
    expect((await http().post("/auth/activate").send({ token: second, password: "otra-clave-larga" })).status).toBe(401);
    expect((await http().post("/auth/login").send({ email: "vendedora@viavinilo.test", password: "mi-clave-de-ventas" })).status).toBe(200);

    const list = await as("owner").get("/admin/users");
    expect(list.body.find((u: { id: string }) => u.id === res.body.id)).toMatchObject({ loginReady: true, invitePending: false });
    expect(await prisma.auditLog.count({ where: { entity: "User", entityId: res.body.id, action: "password_by_link" } })).toBe(1);
    // Solo el dueño invita.
    expect((await as("attention").post(`/admin/users/${res.body.id}/invite`)).status).toBe(403);
  });

  it("D-067: cambiarle los tableros y el rol se aplica al toque y queda en auditoría", async () => {
    const res = await as("owner").patch(`/admin/users/${impresorId}`, { sectorIds: [dtfId, granId] });
    expect(res.body.sectors).toHaveLength(2);
    expect((await as("production").get("/sectors")).body).toHaveLength(2);
    expect(await prisma.auditLog.count({ where: { entity: "User", entityId: impresorId } })).toBe(2);
  });

  it("D-067: cambiar la contraseña no la deja en la auditoría; desactivado no puede entrar", async () => {
    expect((await as("owner").post(`/admin/users/${impresorId}/password`, { password: "nueva-clave-2026" })).status).toBe(200);
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { entityId: impresorId, action: "set_password" } });
    expect(JSON.stringify(audit)).not.toContain("nueva-clave");
    expect((await http().post("/auth/login").send({ email: "impresor@viavinilo.test", password: "tablero-dtf-2026" })).status).toBe(401);

    await as("owner").patch(`/admin/users/${impresorId}`, { active: false });
    expect((await http().post("/auth/login").send({ email: "impresor@viavinilo.test", password: "nueva-clave-2026" })).status).toBe(401);
    expect((await as("production").get("/sectors")).status).toBe(401);
  });

  it("D-067: siempre queda un dueño activo y nadie se saca a sí mismo el acceso", async () => {
    expect((await as("owner").patch(`/admin/users/${ownerId}`, { active: false })).status).toBe(422);
    expect((await as("owner").patch(`/admin/users/${ownerId}`, { roles: ["ATTENTION"] })).status).toBe(422);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: ownerId } })).roles).toEqual(["OWNER"]);
  });
});

describe("Configuración: usuario de sucursal (D-133)", () => {
  it("D-133: el rol Sucursal va solo y con la sucursal; al pasar a otro rol se borra; queda auditado", async () => {
    const base = { name: "Sucursal Chile", email: "chile@viavinilo.test", password: "sucursal-chile-2026" };
    expect((await as("owner").post("/admin/users", { ...base, roles: ["BRANCH"] })).status).toBe(422);
    expect((await as("owner").post("/admin/users", { ...base, roles: ["BRANCH", "ATTENTION"], branch: "chile" })).status).toBe(422);
    expect((await as("owner").post("/admin/users", { ...base, roles: ["BRANCH"], branch: "tucuman" })).status).toBe(400);
    const res = await as("owner").post("/admin/users", { ...base, roles: ["BRANCH"], branch: "chile" });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ roles: ["BRANCH"], branch: "chile" });
    expect(await prisma.user.findUniqueOrThrow({ where: { email: base.email } })).toMatchObject({ roles: ["BRANCH"], branch: "chile" });

    const moved = await as("owner").patch(`/admin/users/${res.body.id}`, { branch: "san-juan" });
    expect(moved.body.branch).toBe("san-juan");
    expect((await as("owner").patch(`/admin/users/${res.body.id}`, { branch: null })).status).toBe(422);
    // D-186: el tilde de ver las dos sucursales se guarda en la sucursal y no queda en otros roles.
    expect((await as("owner").patch(`/admin/users/${res.body.id}`, { seesBothBranches: true })).body.seesBothBranches).toBe(true);
    expect((await as("owner").patch(`/admin/users/${res.body.id}`, { roles: ["ATTENTION"] })).body.seesBothBranches).toBe(false);
    // Al pasar a otro rol, la sucursal se borra.
    expect((await as("owner").patch(`/admin/users/${res.body.id}`, { roles: ["ATTENTION"] })).body).toMatchObject({ roles: ["ATTENTION"], branch: null });
    const audit = await prisma.auditLog.findFirst({ where: { entityId: res.body.id, action: "update" }, orderBy: { createdAt: "asc" } });
    expect(audit?.after).toMatchObject({ branch: "san-juan" });
  });
});

describe("Configuración: permiso para ver los totales (D-089)", () => {
  it("D-089: el dueño le da o le quita a un usuario el permiso de ver los totales en pesos; queda auditado", async () => {
    const created = await as("owner").post("/admin/users", { name: "Caja", email: "caja@viavinilo.test", roles: ["ATTENTION"], password: "caja-clave-2026" });
    expect(created.status).toBe(201);
    expect(created.body.canSeeBilling).toBe(false);
    const on = await as("owner").patch(`/admin/users/${created.body.id}`, { canSeeBilling: true });
    expect(on.body.canSeeBilling).toBe(true);
    const audit = await prisma.auditLog.findFirst({ where: { entity: "User", entityId: created.body.id, action: "update" }, orderBy: { createdAt: "desc" } });
    expect(audit).toMatchObject({ before: { canSeeBilling: false }, after: { canSeeBilling: true } });
    expect((await as("attention").patch(`/admin/users/${created.body.id}`, { canSeeBilling: false })).status).toBe(403);
  });
});

describe("opciones de impresión por tablero (D-095, D-108)", () => {
  it("D-095: el dueño agrega, renombra y desactiva opciones; el código no se repite; queda auditado", async () => {
    expect((await as("attention").post(`/sectors/${dtfId}/variants`, { code: "AGLI", name: "Glitter" })).status).toBe(403);
    const created = await as("owner").post(`/sectors/${dtfId}/variants`, { code: "agli", name: "Glitter" });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ code: "AGLI", name: "Glitter", active: true, tangoSku: null });
    expect((await as("owner").post(`/sectors/${dtfId}/variants`, { code: "AGLI", name: "Otro" })).status).toBe(409);
    const off = await as("owner").patch(`/variants/${created.body.id}`, { active: false, name: "Glitter fino" });
    expect(off.body).toMatchObject({ active: false, name: "Glitter fino" });
    const all = await as("owner").get("/sectors/all");
    expect(all.body.find((s: { id: string }) => s.id === dtfId).variants.map((v: { code: string }) => v.code)).toContain("AGLI");
    const audit = await prisma.auditLog.findFirst({ where: { entity: "SectorVariant", entityId: created.body.id, action: "update" } });
    expect(audit).toMatchObject({ before: { active: true }, after: { active: false, name: "Glitter fino" } });
  });

  it("D-108: guarda el código de Tango y los anchos; el código de Tango no se repite; el código no lleva guiones", async () => {
    expect((await as("owner").post(`/sectors/${dtfId}/variants`, { code: "A-SET", name: "Con guion" })).status).toBe(400);
    const created = await as("owner").post(`/sectors/${dtfId}/variants`, { code: "ASET", name: "Jersey Set", tangoSku: "ZZTEST001", width: "160", usableWidth: "155" });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ code: "ASET", tangoSku: "ZZTEST001", width: "160", usableWidth: "155" });
    const dup = await as("owner").post(`/sectors/${dtfId}/variants`, { code: "ASET2", name: "Otra", tangoSku: "ZZTEST001" });
    expect(dup.status).toBe(409);
    expect(dup.body.message).toBe("Ese código de Tango ya lo tiene otra opción de este tablero");
    const edited = await as("owner").patch(`/variants/${created.body.id}`, { width: "150", usableWidth: "145" });
    expect(edited.body).toMatchObject({ width: "150", usableWidth: "145", tangoSku: "ZZTEST001" });
  });

  it("D-117: el mismo material puede estar en otro tablero con el mismo código y el mismo código de Tango", async () => {
    const inDtf = await as("owner").post(`/sectors/${dtfId}/variants`, { code: "AJBB", name: "Vinilo Jaspe base blanca", tangoSku: "ZZTEST002" });
    expect(inDtf.status).toBe(201);
    const inGranFormato = await as("owner").post(`/sectors/${granId}/variants`, { code: "AJBB", name: "Vinilo Jaspe base blanca", tangoSku: "ZZTEST002", width: "106, 127, 137, 152" });
    expect(inGranFormato.status).toBe(201);
    expect(inGranFormato.body).toMatchObject({ code: "AJBB", width: "106, 127, 137, 152" });
    const dup = await as("owner").post(`/sectors/${granId}/variants`, { code: "AJBB", name: "Otro" });
    expect(dup.status).toBe(409);
    expect(dup.body.message).toBe("Ese código ya lo usa otra opción de este tablero");
  });
});

describe("Configuración: máquinas y motivos de error (D-067)", () => {
  it("D-067: el dueño crea una máquina para un tablero y la desactiva", async () => {
    const created = await as("owner").post("/admin/machines", { name: "DTF 60 nueva", sectorIds: [dtfId] });
    expect(created.status).toBe(201);
    const list = await as("owner").get("/admin/machines");
    expect(list.body.find((m: { name: string }) => m.name === "DTF 60 nueva").sectors[0].name).toBe("DTF");
    expect((await as("owner").patch(`/admin/machines/${created.body.id}`, { active: false })).status).toBe(200);
    expect((await prisma.machine.findUniqueOrThrow({ where: { id: created.body.id } })).active).toBe(false);
  });

  it("D-155: el dueño cambia el nombre de una máquina; un nombre repetido no se acepta y queda auditado", async () => {
    const a = await as("owner").post("/admin/machines", { name: "Plotter viejo", sectorIds: [dtfId] });
    await as("owner").post("/admin/machines", { name: "Mimaki 1", sectorIds: [dtfId] });
    expect((await as("owner").patch(`/admin/machines/${a.body.id}`, { name: "  Roland 64  " })).status).toBe(200);
    expect((await prisma.machine.findUniqueOrThrow({ where: { id: a.body.id } })).name).toBe("Roland 64");
    const dup = await as("owner").patch(`/admin/machines/${a.body.id}`, { name: "Mimaki 1" });
    expect(dup.status).toBe(409);
    expect(dup.body.message).toBe("Ya hay una máquina con ese nombre");
    expect((await as("attention").patch(`/admin/machines/${a.body.id}`, { name: "Otra" })).status).toBe(403);
    const audit = await prisma.auditLog.findFirst({ where: { entity: "Machine", entityId: a.body.id, action: "update" }, orderBy: { createdAt: "desc" } });
    expect(audit?.after).toMatchObject({ name: "Roland 64" });
  });

  it("D-067: el dueño agrega un motivo de error y aparece en el tablero; desactivado deja de aparecer", async () => {
    const created = await as("owner").post("/admin/error-reasons", { label: "Falta el fondo transparente" });
    expect(created.status).toBe(201);
    expect((await as("attention").get("/file-error-reasons")).body.map((r: { label: string }) => r.label)).toContain("Falta el fondo transparente");
    await as("owner").patch(`/admin/error-reasons/${created.body.id}`, { active: false });
    expect((await as("attention").get("/file-error-reasons")).body.map((r: { label: string }) => r.label)).not.toContain("Falta el fondo transparente");
  });

  it("D-166: un motivo puede no ser del archivo (el pedido queda en espera) y se puede cambiar", async () => {
    const created = await as("owner").post("/admin/error-reasons", { label: "Esperando la tela", onHold: true });
    const find = async () => (await as("owner").get("/admin/error-reasons")).body.find((r: { id: string }) => r.id === created.body.id);
    expect(await find()).toMatchObject({ label: "Esperando la tela", onHold: true });
    await as("owner").patch(`/admin/error-reasons/${created.body.id}`, { onHold: false });
    expect(await find()).toMatchObject({ onHold: false });
    expect((await as("owner").post("/admin/error-reasons", { label: "Sin aclarar" })).status).toBe(201);
  });
});

describe("campanita: avisos reales y tiempos configurables (D-067)", () => {
  it("D-067: sin nada pendiente no hay avisos", async () => {
    expect((await as("attention").get("/notifications")).body).toEqual({ total: 0, items: [] });
  });

  it("D-067: avisa chats que piden asesor, chats sin atención, mensajes nuevos, pedidos sin cotizar y altas pendientes", async () => {
    const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000);
    const c = await prisma.customer.create({ data: { status: "ACTIVE", firstName: "Ana" } });
    const c2 = await prisma.customer.create({ data: { status: "ACTIVE", firstName: "Beto" } });
    await prisma.customer.create({ data: { status: "PENDING", createdAt: hoursAgo(30) } });
    await prisma.conversation.create({ data: { customerId: c.id, staffUnread: 2, lastMessageAt: hoursAgo(2), needsHuman: true } });
    await prisma.conversation.create({ data: { customerId: c2.id, staffUnread: 1, lastMessageAt: new Date() } });
    await prisma.jobOrder.create({ data: { customerId: c.id, sectorId: dtfId, status: "RECEIVED", source: "EMAIL", createdAt: hoursAgo(6) } });
    await prisma.jobOrder.create({ data: { customerId: c.id, sectorId: granId, status: "RECEIVED", source: "EMAIL", fileCheck: { verdict: "error", detail: "x" } } });

    const res = await as("attention").get("/notifications");
    const byKind = Object.fromEntries(res.body.items.map((i: { kind: string; count: number }) => [i.kind, i.count]));
    expect(byKind).toEqual({ needs_human: 1, unattended: 1, unread: 1, file_problem: 1, unquoted: 1, pending_signup: 1 });
    expect(res.body.total).toBe(6);
    // Lo urgente va primero.
    expect(res.body.items[0].level).toBe("urgent");
  });

  it("D-142: un alta pendiente que llega por mail aparece en la campanita al instante", async () => {
    const count = async () => (await as("attention").get("/notifications")).body.items.find((i: { kind: string }) => i.kind === "pending_signup")?.count ?? 0;
    const before = await count();
    const fresh = await prisma.customer.create({ data: { status: "PENDING", firstName: "Recién", lastName: "Llegada" } });
    expect(await count()).toBe(before + 1);
    await prisma.customer.update({ where: { id: fresh.id }, data: { deletedAt: new Date() } });
  });

  it("D-139: un alta pedida desde la app avisa enseguida y hace ruido; no se cuenta dos veces", async () => {
    const before = (await as("attention").get("/notifications")).body.items.find((i: { kind: string }) => i.kind === "pending_signup")?.count ?? 0;
    // Pedida hace 30 h: igual va en su propio aviso, no en "sin aprobar hace más de X horas".
    const old = await prisma.customer.create({ data: { status: "PENDING", firstName: "Desde", lastName: "App", createdAt: new Date(Date.now() - 30 * 3_600_000) } });
    const fresh = await prisma.customer.create({ data: { status: "PENDING", firstName: "Recien", lastName: "App" } });
    for (const c of [old, fresh]) await prisma.auditLog.create({ data: { entity: "Customer", entityId: c.id, action: "signup_request" } });
    const items: { kind: string; count: number; loud: boolean }[] = (await as("attention").get("/notifications")).body.items;
    expect(items.find((i) => i.kind === "app_signup")).toMatchObject({ count: 2, loud: true, href: "/ventas/clientes?tab=pendientes" });
    expect(items.find((i) => i.kind === "pending_signup")?.count ?? 0).toBe(before);
    await prisma.customer.update({ where: { id: fresh.id }, data: { status: "ACTIVE" } });
    // Con una sola, el aviso abre directo su ficha.
    expect((await as("attention").get("/notifications")).body.items.find((i: { kind: string }) => i.kind === "app_signup")).toMatchObject({ count: 1, href: `/ventas/clientes/${old.id}` });
    await prisma.customer.update({ where: { id: old.id }, data: { deletedAt: new Date() } });
  });

  it("D-141: el dueño prende o apaga cada mensaje del control del archivo; al prenderlo cuenta desde ese momento", async () => {
    const app = { ok: "app", review: "app", error: "app", marked: "both" };
    expect((await as("owner").get("/settings/file-check-notices")).body).toEqual({ ok: false, review: false, error: false, marked: false, channels: app });
    expect((await as("attention").put("/settings/file-check-notices", { ok: true, review: false, error: false, marked: false, channels: app })).status).toBe(403);
    const on = await as("owner").put("/settings/file-check-notices", { ok: true, review: false, error: true, marked: true, channels: app });
    expect(on.body).toEqual({ ok: true, review: false, error: true, marked: true, channels: app });
    const saved = (await prisma.appSetting.findUniqueOrThrow({ where: { key: "file-check-notices" } })).value as Record<string, string | null>;
    expect(saved.review).toBeNull();
    expect(Date.now() - Date.parse(saved.ok!)).toBeLessThan(60_000);
    // Volver a guardar con el mismo prendido no cambia desde cuándo cuenta.
    await as("owner").put("/settings/file-check-notices", { ok: true, review: true, error: false, marked: true, channels: app });
    const again = (await prisma.appSetting.findUniqueOrThrow({ where: { key: "file-check-notices" } })).value as Record<string, string | null>;
    expect(again).toMatchObject({ ok: saved.ok, error: null });
    expect(await prisma.auditLog.count({ where: { entityId: "file-check-notices" } })).toBe(2);
  });

  it("D-146: el dueño elige por dónde va cada mensaje: por la app, por mail o por los dos", async () => {
    const channels = { ok: "both", review: "mail", error: "app", marked: "mail" };
    const res = await as("owner").put("/settings/file-check-notices", { ok: true, review: false, error: false, marked: false, channels });
    expect(res.body.channels).toEqual(channels);
    expect((await as("owner").get("/settings/file-check-notices")).body.channels).toEqual(channels);
    expect((await as("owner").put("/settings/file-check-notices", { ok: true, review: false, error: false, marked: false, channels: { ...channels, ok: "fax" } })).status).toBe(400);
  });

  it("D-119: el dueño carga el WhatsApp y el teléfono de cada sucursal; hasta entonces van los provisorios", async () => {
    expect((await as("owner").get("/admin/branch-contacts")).body).toEqual(DEFAULT_BRANCH_CONTACTS);
    const contacts = { chile: { whatsapp: "387 466-9944", phone: "0387 431-0000" }, "san-juan": { whatsapp: "387 466-9945", phone: "0387 421-0000" } };
    expect((await as("attention").put("/admin/branch-contacts", contacts)).status).toBe(403);
    expect((await as("owner").put("/admin/branch-contacts", { ...contacts, chile: { whatsapp: "123", phone: "1" } })).status).toBe(400);
    const res = await as("owner").put("/admin/branch-contacts", contacts);
    expect(res.body.chile).toEqual({ whatsapp: "+5493874669944", phone: "0387 431-0000" });
    expect(await prisma.auditLog.count({ where: { entity: "AppSetting", entityId: "branch-contacts" } })).toBe(1);
    await prisma.appSetting.delete({ where: { key: "branch-contacts" } });
  });

  it("D-067: el dueño cambia los tiempos y los avisos lo respetan", async () => {
    expect((await as("attention").put("/admin/alerts", { unansweredMinutes: 5, unquotedHours: 1, pendingSignupHours: 1 })).status).toBe(403);
    const res = await as("owner").put("/admin/alerts", { unansweredMinutes: 240, unquotedHours: 12 });
    // Lo que no manda queda con el valor por defecto.
    expect(res.body).toEqual({ ...DEFAULT_ALERT_SETTINGS, unansweredMinutes: 240, unquotedHours: 12 });
    const kinds = (await as("attention").get("/notifications")).body.items.map((i: { kind: string }) => i.kind);
    // Con 4 h de tolerancia el chat de hace 2 h ya no está "sin atención": cuenta como mensajes nuevos.
    expect(kinds).not.toContain("unattended");
    expect(kinds).not.toContain("unquoted");
    // D-142: las altas pendientes no esperan: avisan apenas llegan.
    expect(kinds).toContain("pending_signup");
    expect(kinds).toContain("unread");
  });

  it("D-128: los avisos cuentan desde la fecha elegida, avisan los comprobantes y marcan cuáles hacen ruido", async () => {
    const c = await prisma.customer.create({ data: { status: "ACTIVE", firstName: "Compro" } });
    await prisma.conversation.create({ data: { customerId: c.id, staffUnread: 1, lastMessageAt: new Date(), receiptAt: new Date() } });
    let items = (await as("attention").get("/notifications")).body.items as { kind: string; loud: boolean; count: number }[];
    expect(items.find((i) => i.kind === "receipt")).toMatchObject({ count: 1, loud: true });
    expect(items.find((i) => i.kind === "needs_human")?.loud).toBe(true);
    // Desde mañana: no queda nada de lo anterior.
    const tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
    await as("owner").put("/admin/alerts", { ...DEFAULT_ALERT_SETTINGS, countSince: tomorrow });
    items = (await as("attention").get("/notifications")).body.items;
    expect(items).toEqual([]);
    await as("owner").put("/admin/alerts", DEFAULT_ALERT_SETTINGS);
  });
});
