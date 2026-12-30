import type { INestApplication } from "@nestjs/common";
import type { PrismaClient } from "@prisma/client";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hashPassword } from "../src/auth/password";
import { startTestDb } from "./test-db";

let app: INestApplication;
let prisma: PrismaClient;
let stopDb: () => Promise<void>;
const tokens: Record<"owner" | "attention" | "production" | "branch", string> = { owner: "", attention: "", production: "", branch: "" };

const PASSWORD = "clave-de-prueba-123";

/** Firma un token como lo haría el login, sin gastar intentos del límite de 5 por minuto. */
async function tokenFor(email: string) {
  const { JwtService } = await import("@nestjs/jwt");
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  return app.get(JwtService).signAsync({ sub: user.id });
}

const api = (role: keyof typeof tokens) => ({
  get: (url: string) => request(app.getHttpServer()).get(url).set("Authorization", `Bearer ${tokens[role]}`),
  post: (url: string, body?: object) =>
    request(app.getHttpServer()).post(url).set("Authorization", `Bearer ${tokens[role]}`).send(body),
  patch: (url: string, body: object) =>
    request(app.getHttpServer()).patch(url).set("Authorization", `Bearer ${tokens[role]}`).send(body),
  delete: (url: string) => request(app.getHttpServer()).delete(url).set("Authorization", `Bearer ${tokens[role]}`),
});

const newCustomer = (n: number) => ({
  firstName: "Juan",
  lastName: `Pérez ${n}`,
  dni: `30.000.00${n}`,
  emails: [`Juan${n}@Example.com`],
  phones: [`387 466-99${String(n).padStart(2, "0")}`],
});

beforeAll(async () => {
  const testDb = await startTestDb();
  stopDb = testDb.stop;
  process.env.DATABASE_URL = testDb.url;
  process.env.JWT_SECRET = "secreto-de-prueba-de-al-menos-32-caracteres";

  const { NestFactory } = await import("@nestjs/core");
  const { AppModule } = await import("../src/app.module");
  const { PrismaService } = await import("../src/prisma/prisma.service");
  app = await NestFactory.create(AppModule, { logger: false });
  await app.init();
  prisma = app.get(PrismaService);

  const passwordHash = await hashPassword(PASSWORD);
  await prisma.user.createMany({
    data: [
      { email: "duenio@viavinilo.test", name: "Dueño", roles: ["OWNER"], passwordHash },
      { email: "asesor@viavinilo.test", name: "Asesor", roles: ["ATTENTION"], passwordHash },
      { email: "impresor@viavinilo.test", name: "Impresor", roles: ["PRODUCTION"], passwordHash },
      { email: "baja@viavinilo.test", name: "Ex empleado", roles: ["OWNER"], passwordHash, active: false },
      { email: "sucursal@viavinilo.test", name: "Sucursal", roles: ["BRANCH"], branch: "san-juan", passwordHash },
    ],
  });
  tokens.owner = await tokenFor("duenio@viavinilo.test");
  tokens.attention = await tokenFor("asesor@viavinilo.test");
  tokens.production = await tokenFor("impresor@viavinilo.test");
  tokens.branch = await tokenFor("sucursal@viavinilo.test");
});

afterAll(async () => {
  await app?.close();
  await stopDb?.();
});

describe("auth del personal", () => {
  it("/health es público", async () => {
    const res = await request(app.getHttpServer()).get("/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok", db: "ok" });
  });

  it("sin token no se puede usar la API", async () => {
    const res = await request(app.getHttpServer()).get("/customers");
    expect(res.status).toBe(401);
  });

  it("con email y contraseña correctos devuelve el token y el usuario", async () => {
    const res = await request(app.getHttpServer())
      .post("/auth/login")
      .send({ email: " Asesor@ViaVinilo.test ", password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({ email: "asesor@viavinilo.test", roles: ["ATTENTION"] });
    const me = await request(app.getHttpServer())
      .get("/auth/me")
      .set("Authorization", `Bearer ${res.body.accessToken}`);
    expect(me.status).toBe(200);
  });

  it("con contraseña incorrecta o usuario inactivo no entra, con el mismo mensaje", async () => {
    const wrong = await request(app.getHttpServer())
      .post("/auth/login")
      .send({ email: "duenio@viavinilo.test", password: "incorrecta-123" });
    const inactive = await request(app.getHttpServer())
      .post("/auth/login")
      .send({ email: "baja@viavinilo.test", password: PASSWORD });
    expect(wrong.status).toBe(401);
    expect(inactive.status).toBe(401);
    expect(wrong.body.message).toBe(inactive.body.message);
  });

  it("/auth/me devuelve el usuario y sus roles, sin la contraseña", async () => {
    const res = await api("attention").get("/auth/me");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ email: "asesor@viavinilo.test", roles: ["ATTENTION"] });
    expect(JSON.stringify(res.body)).not.toContain("scrypt");
  });

  it("D-017: si desactivan al usuario, su token deja de servir en el acto", async () => {
    await prisma.user.create({
      data: {
        email: "temporal@viavinilo.test",
        name: "Temporal",
        roles: ["ATTENTION"],
        passwordHash: await hashPassword(PASSWORD),
      },
    });
    const token = await tokenFor("temporal@viavinilo.test");
    const before = await request(app.getHttpServer()).get("/auth/me").set("Authorization", `Bearer ${token}`);
    expect(before.status).toBe(200);
    await prisma.user.update({ where: { email: "temporal@viavinilo.test" }, data: { active: false } });
    const res = await request(app.getHttpServer()).get("/auth/me").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(401);
  });

  it("un token adulterado o firmado con otra clave no sirve", async () => {
    const res = await request(app.getHttpServer())
      .get("/auth/me")
      .set("Authorization", `Bearer ${tokens.owner.slice(0, -4)}xxxx`);
    expect(res.status).toBe(401);
  });

  it("limita los intentos de login a 5 por minuto", async () => {
    // Los tests de arriba ya usaron 3 intentos en este minuto.
    const statuses: number[] = [];
    for (let i = 0; i < 4; i++) {
      const res = await request(app.getHttpServer())
        .post("/auth/login")
        .send({ email: "duenio@viavinilo.test", password: "incorrecta-123" });
      statuses.push(res.status);
    }
    expect(statuses).toEqual([401, 401, 429, 429]);
  });
});

describe("clientes", () => {
  let customerId: string;

  it("actualización §2.1: el asesor da de alta un cliente activo con número de cliente", async () => {
    const res = await api("attention").post("/customers", newCustomer(1));
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ status: "ACTIVE", dni: "30000001", firstName: "Juan" });
    expect(res.body.customerNumber).toBeGreaterThan(0);
    expect(res.body.emails[0]).toMatchObject({ email: "juan1@example.com", isPrimary: true });
    expect(res.body.phones[0]).toMatchObject({ phone: "+5493874669901", isPrimary: true });
    customerId = res.body.id;

    const audit = await prisma.auditLog.findMany({ where: { entityId: customerId } });
    expect(audit.map((a) => a.action)).toEqual(["create"]);
  });

  it("los números de cliente son únicos y correlativos", async () => {
    const res = await api("attention").post("/customers", newCustomer(2));
    const first = await api("attention").get(`/customers/${customerId}`);
    expect(res.body.customerNumber).toBe(first.body.customerNumber + 1);
  });

  it("D-017: producción puede consultar pero no dar de alta", async () => {
    expect((await api("production").get("/customers")).status).toBe(200);
    const res = await api("production").post("/customers", newCustomer(3));
    expect(res.status).toBe(403);
    expect(res.body.message).toBe("No tenés permiso para hacer esto");
  });

  it("valida los datos mínimos y responde por campo en español", async () => {
    const res = await api("attention").post("/customers", { ...newCustomer(4), dni: "12", emails: [] });
    expect(res.status).toBe(400);
    expect(res.body.errors).toMatchObject({
      dni: "El DNI tiene que tener 7 u 8 números",
      emails: "Cargá al menos un email",
    });
  });

  it("no permite repetir DNI, email ni teléfono entre clientes", async () => {
    const dni = await api("attention").post("/customers", { ...newCustomer(5), dni: "30.000.001" });
    expect(dni.status).toBe(409);
    expect(dni.body.message).toBe("Ya existe un cliente con ese DNI");

    const email = await api("attention").post("/customers", { ...newCustomer(6), emails: ["JUAN1@example.com"] });
    expect(email.status).toBe(409);
    expect(email.body.message).toBe("Ese email ya está cargado en otro cliente");

    // El mismo celular escrito con 15: es el mismo número (I-12).
    const phone = await api("attention").post("/customers", { ...newCustomer(7), phones: ["0387 15 466-9901"] });
    expect(phone.status).toBe(409);
    expect(phone.body.message).toBe("Ese teléfono ya está cargado en otro cliente");
  });

  it("busca por nombre y apellido, número de cliente, DNI, email y teléfono", async () => {
    const { body: c } = await api("attention").get(`/customers/${customerId}`);
    const searches = [
      "juan pérez 1",
      "PEREZ 1 juan", // sin tildes, en mayúsculas y en otro orden
      String(c.customerNumber),
      "30000001",
      "juan1@",
      "466-9901",
    ];
    for (const search of searches) {
      const res = await api("production").get(`/customers?search=${encodeURIComponent(search)}`);
      expect(res.status).toBe(200);
      expect(res.body.items.map((i: { id: string }) => i.id)).toContain(customerId);
    }
  });

  it("D-181: busca también por la empresa, con o sin tildes, sola o junto al nombre", async () => {
    const { body: before } = await api("attention").get(`/customers/${customerId}`);
    await api("attention").patch(`/customers/${customerId}`, { businessName: "Gráfica Norteña" });
    for (const search of ["gráfica norteña", "GRAFICA", "nortena", "juan gráfica"]) {
      const res = await api("production").get(`/customers?search=${encodeURIComponent(search)}`);
      expect(res.body.items.map((i: { id: string }) => i.id)).toContain(customerId);
    }
    const none = await api("production").get(`/customers?search=${encodeURIComponent("gráfica sureña")}`);
    expect(none.body.items.map((i: { id: string }) => i.id)).not.toContain(customerId);
    await api("attention").patch(`/customers/${customerId}`, { businessName: before.businessName });
  });

  it("agrega un segundo email y lo puede marcar como principal", async () => {
    const res = await api("attention").post(`/customers/${customerId}/emails`, {
      email: "Compras@Juan.com",
      isPrimary: true,
    });
    expect(res.status).toBe(201);
    expect(res.body.emails).toHaveLength(2);
    expect(res.body.emails[0]).toMatchObject({ email: "compras@juan.com", isPrimary: true });
    expect(res.body.emails.filter((e: { isPrimary: boolean }) => e.isPrimary)).toHaveLength(1);
  });

  it("un cliente activo no puede quedarse sin teléfono", async () => {
    const { body: c } = await api("attention").get(`/customers/${customerId}`);
    const res = await api("attention").delete(`/customers/${customerId}/phones/${c.phones[0].id}`);
    expect(res.status).toBe(422);
  });

  it("actualización §2.1: las notas internas se pueden editar y quedan en auditoría", async () => {
    const res = await api("attention").patch(`/customers/${customerId}`, { internalNotes: "Buen cliente" });
    expect(res.status).toBe(200);
    expect(res.body.internalNotes).toBe("Buen cliente");
    const audit = await prisma.auditLog.findFirst({ where: { entityId: customerId, action: "update" } });
    expect(audit).not.toBeNull();
  });

  it("bloquear exige motivo y queda en auditoría; desbloquear vuelve a activo", async () => {
    expect((await api("attention").post(`/customers/${customerId}/block`, {})).status).toBe(400);
    const blocked = await api("attention").post(`/customers/${customerId}/block`, { reason: "Deuda" });
    expect(blocked.body.status).toBe("BLOCKED");
    const unblocked = await api("attention").post(`/customers/${customerId}/unblock`);
    expect(unblocked.body.status).toBe("ACTIVE");
    const audit = await prisma.auditLog.findFirst({ where: { entityId: customerId, action: "block" } });
    expect(audit?.after).toMatchObject({ status: "BLOCKED", reason: "Deuda" });
  });

  describe("alta pendiente (D-014)", () => {
    let pendingId: string;

    beforeAll(async () => {
      // Así llega un cliente desde un mail de alguien que no está dado de alta.
      const pending = await prisma.customer.create({
        data: { status: "PENDING", emails: { create: { email: "nuevo@gremio.test", isPrimary: true } } },
      });
      pendingId = pending.id;
    });

    it("actualización §2.1: no se aprueba sin los datos mínimos y dice qué falta", async () => {
      const res = await api("attention").post(`/customers/${pendingId}/approve`);
      expect(res.status).toBe(422);
      expect(res.body.missing).toEqual(["nombre", "apellido", "DNI o CUIT", "teléfono"]);
    });

    it("con los datos completos, el asesor lo aprueba y queda registrado quién", async () => {
      await api("attention").patch(`/customers/${pendingId}`, { firstName: "Ana", lastName: "Gómez", dni: "28123456" });
      const found = await api("attention").get("/customers?search=gomez");
      expect(found.body.items.map((i: { id: string }) => i.id)).toContain(pendingId);
      await api("attention").post(`/customers/${pendingId}/phones`, { phone: "387 555-1234" });
      const res = await api("attention").post(`/customers/${pendingId}/approve`);
      expect(res.status).toBe(200);
      expect(res.body.status).toBe("ACTIVE");
      const user = await prisma.user.findUnique({ where: { email: "asesor@viavinilo.test" } });
      expect(res.body.approvedById).toBe(user?.id);
    });

    it("no se puede aprobar dos veces", async () => {
      const res = await api("attention").post(`/customers/${pendingId}/approve`);
      expect(res.status).toBe(422);
    });

    it("D-139: si el teléfono o el email ya son de otro cliente, dice de cuál, para unirlos o eliminar el duplicado", async () => {
      const dup = await prisma.customer.create({ data: { status: "PENDING", firstName: "Juan", lastName: "Repetido" } });
      const phone = await api("attention").post(`/customers/${dup.id}/phones`, { phone: "0387 15 466-9901" });
      expect(phone.status).toBe(409);
      expect(phone.body.message).toMatch(/^Ese teléfono ya es del cliente N\.º \d+ \(Juan Pérez 1\)\./);
      const email = await api("attention").post(`/customers/${dup.id}/emails`, { email: "JUAN1@example.com" });
      expect(email.status).toBe(409);
      expect(email.body.message).toMatch(/^Ese email ya es del cliente N\.º \d+ \(Juan Pérez 1\)\./);
    });

    it("D-017: producción no puede aprobar altas", async () => {
      const res = await api("production").post(`/customers/${pendingId}/approve`);
      expect(res.status).toBe(403);
    });

    it("D-054: muestra los clientes parecidos (mismo nombre, teléfono o el N.º que dijo tener)", async () => {
      const claimed = await prisma.customer.create({ data: { status: "ACTIVE", firstName: "Otro", lastName: "Cliente" } });
      const dup = await prisma.customer.create({
        data: {
          status: "PENDING",
          firstName: "Ana",
          lastName: "Gómez",
          searchText: "ana gomez",
          internalNotes: `Dice ser el cliente N.º ${claimed.customerNumber}`,
          emails: { create: { email: "ana.otra@gremio.test", isPrimary: true } },
        },
      });
      const res = await api("attention").get(`/customers/${dup.id}/matches`);
      expect(res.status).toBe(200);
      expect(res.body.map((m: { id: string }) => m.id).sort()).toEqual([pendingId, claimed.id].sort());
    });

    it("D-054: rechazar un alta exige motivo, la bloquea y queda en auditoría", async () => {
      const spam = await prisma.customer.create({
        data: { status: "PENDING", emails: { create: { email: "spam@gremio.test", isPrimary: true } } },
      });
      expect((await api("attention").post(`/customers/${spam.id}/reject`, {})).status).toBe(400);
      const res = await api("attention").post(`/customers/${spam.id}/reject`, { reason: "Duplicado del N.º 10" });
      expect(res.status).toBe(200);
      expect(res.body.status).toBe("BLOCKED");
      const audit = await prisma.auditLog.findFirst({ where: { entityId: spam.id, action: "reject" } });
      expect(audit?.after).toMatchObject({ status: "BLOCKED", reason: "Duplicado del N.º 10" });
      // Un cliente activo no se "rechaza".
      expect((await api("attention").post(`/customers/${pendingId}/reject`, { reason: "x" })).status).toBe(422);
    });
  });

  describe("baja", () => {
    it("D-017 y D-142: solo el dueño da de baja; el email, el teléfono, el DNI y el CUIT quedan libres para otra alta", async () => {
      const created = await api("attention").post("/customers", { ...newCustomer(8), cuit: "20-12345678-6" });
      expect((await api("attention").delete(`/customers/${created.body.id}`)).status).toBe(403);
      expect((await api("owner").delete(`/customers/${created.body.id}`)).status).toBe(204);
      expect((await api("owner").get(`/customers/${created.body.id}`)).status).toBe(404);

      // Mismo email, teléfono, DNI y CUIT: la ficha eliminada ya no los ocupa.
      const again = await api("attention").post("/customers", { ...newCustomer(8), cuit: "20-12345678-6" });
      expect(again.status).toBe(201);
      const audit = await prisma.auditLog.findFirstOrThrow({ where: { entityId: created.body.id, action: "delete" } });
      expect(audit.before).toMatchObject({ dni: "30000008", cuit: "20123456786" });
    });
  });
});

describe("unir un alta pendiente con el cliente que ya existía (D-195)", () => {
  let sectorId = "";
  beforeAll(async () => {
    sectorId = (await prisma.sector.create({ data: { code: "UNIR", name: "Tablero de prueba D-195" } })).id;
  });

  /** Cliente importado sin mail y el alta que armó su primer mail, con un pedido y su conversación. */
  async function duplicate(n: number) {
    const real = await prisma.customer.create({
      data: {
        status: "ACTIVE",
        firstName: "Carla",
        lastName: `Ruiz ${n}`,
        searchText: `carla ruiz ${n}`,
        dni: `3111122${n}`,
        phones: { create: { phone: `+54938750000${n}${n}`, isPrimary: true } },
        conversation: { create: { staffUnread: 1, lastMessagePreview: "Hola" } },
      },
    });
    const pending = await prisma.customer.create({
      data: {
        status: "PENDING",
        internalNotes: "Alta creada por mail",
        emails: { create: { email: `carlita${n}@correo.test`, isPrimary: true } },
        jobs: {
          create: {
            sectorId,
            source: "EMAIL",
            status: "RECEIVED",
            description: "Lona",
            requestedSpecs: { subject: "Lona 2x1", body: `Carla Ruiz ${n}\nDNI: 31.111.22${n}` },
          },
        },
        conversation: {
          create: {
            staffUnread: 2,
            needsHuman: true,
            needsHumanReason: "Pide por mail cancelar un pedido",
            lastMessagePreview: "Va la lona",
            messages: { create: { direction: "IN", channel: "MAIL", body: "Va la lona" } },
          },
        },
      },
    });
    return { real, pending };
  }

  it("D-195: encuentra al cliente por el DNI que escribió en el mail y lo lista para unir", async () => {
    const { real, pending } = await duplicate(1);
    const res = await api("attention").get(`/customers/${pending.id}/matches`);
    expect(res.status).toBe(200);
    expect(res.body[0]).toMatchObject({ id: real.id, reasons: ["DNI", "NAME_IN_MAIL"], sure: true });
    const list = await api("attention").get("/customers/pending-matches");
    expect(list.body.find((m: { pending: { id: string } }) => m.pending.id === pending.id)).toMatchObject({
      pending: { customerNumber: pending.customerNumber, firstName: null, email: "carlita1@correo.test", openJobs: 1 },
      match: { id: real.id, sure: true },
    });
  });

  it("D-195: unir pasa pedidos, mail y conversación a la ficha real y da de baja el alta", async () => {
    const { real, pending } = await duplicate(2);
    const res = await api("attention").post(`/customers/${pending.id}/merge`, { into: real.id });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: real.id, jobs: 1, emails: ["carlita2@correo.test"] });

    const after = await prisma.customer.findUniqueOrThrow({
      where: { id: real.id },
      include: { emails: true, jobs: true, conversation: { include: { messages: true } } },
    });
    expect(after.emails).toMatchObject([{ email: "carlita2@correo.test", isPrimary: true }]);
    expect(after.jobs).toHaveLength(1);
    expect(after.conversation).toMatchObject({
      staffUnread: 3,
      needsHuman: true,
      lastMessagePreview: "Va la lona",
    });
    expect(after.conversation?.messages.map((m) => m.body)).toEqual(["Va la lona"]);
    expect(after.internalNotes).toBe(`Se unió el alta N.º ${pending.customerNumber} (carlita2@correo.test).\nAlta creada por mail`);
    expect(await prisma.conversation.count({ where: { customerId: pending.id } })).toBe(0);
    expect((await api("attention").get(`/customers/${pending.id}`)).status).toBe(404);
    expect(
      await prisma.auditLog.count({ where: { entityId: { in: [real.id, pending.id] }, action: "merge" } }),
    ).toBe(2);
  });

  it("D-203: dos fichas activas del mismo cliente se unen: pedidos y mails pasan a la que queda", async () => {
    const { real } = await duplicate(4);
    const twin = await prisma.customer.create({
      data: {
        status: "ACTIVE",
        firstName: "Adolfo",
        lastName: "Ruiz",
        emails: { create: { email: "adolfo4@correo.test", isPrimary: true } },
        jobs: { create: { sectorId, source: "EMAIL", status: "RECEIVED", description: "Vinilo" } },
      },
    });
    const res = await api("branch").post(`/customers/${twin.id}/merge`, { into: real.id });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: real.id, jobs: 1, emails: ["adolfo4@correo.test"] });
    const after = await prisma.customer.findUniqueOrThrow({ where: { id: real.id }, include: { emails: true, jobs: true } });
    expect(after.emails.map((e) => e.email)).toEqual(["adolfo4@correo.test"]);
    expect(after.jobs).toHaveLength(1);
    expect(after.internalNotes).toBe(`Se unió la ficha N.º ${twin.customerNumber} (adolfo4@correo.test).`);
    expect((await prisma.customer.findUniqueOrThrow({ where: { id: twin.id } })).deletedAt).not.toBeNull();
  });

  it("D-203: si la ficha que se da de baja usaba la app, la contraseña y sus celulares pasan a la que queda; si la otra ya tenía, la conserva", async () => {
    const { real } = await duplicate(6);
    const twin = (n: number) =>
      prisma.customer.create({
        data: {
          status: "ACTIVE",
          firstName: "Adolfo",
          appPasswordHash: `scrypt$${n}`,
          appPasswordSetAt: new Date(),
          pushSubscriptions: { create: { endpoint: `https://push.test/${n}`, p256dh: "k", auth: "a" } },
        },
      });
    const hashOf = async () => (await prisma.customer.findUniqueOrThrow({ where: { id: real.id }, omit: { appPasswordHash: false } })).appPasswordHash;
    for (const n of [61, 62]) {
      const from = await twin(n);
      expect((await api("branch").post(`/customers/${from.id}/merge`, { into: real.id })).status).toBe(200);
      expect(await hashOf()).toBe("scrypt$61");
      expect(JSON.stringify(await prisma.auditLog.findMany({ where: { entityId: from.id } }))).not.toContain("scrypt$");
    }
    expect(await prisma.pushSubscription.count({ where: { customerId: real.id } })).toBe(2);
  });

  it("D-203: dos fichas activas con DNI distinto no se unen, ni una bloqueada", async () => {
    const a = await prisma.customer.create({ data: { status: "ACTIVE", firstName: "Ana", dni: "20111333" } });
    const b = await prisma.customer.create({ data: { status: "ACTIVE", firstName: "Ana", dni: "20111334" } });
    const res = await api("branch").post(`/customers/${a.id}/merge`, { into: b.id });
    expect(res.status).toBe(422);
    expect(res.body.message).toContain("DNI distinto");
    await prisma.customer.update({ where: { id: a.id }, data: { dni: null, status: "BLOCKED" } });
    expect((await api("branch").post(`/customers/${a.id}/merge`, { into: b.id })).status).toBe(422);
  });

  it("D-203: la sucursal edita clientes, sus mails y teléfonos, y busca fichas parecidas; no borra ni bloquea", async () => {
    const { real } = await duplicate(5);
    expect((await api("branch").get("/customers?search=Ruiz")).status).toBe(200);
    expect((await api("branch").get(`/customers/${real.id}`)).status).toBe(200);
    // Por N.º exacto: no trae a los que tienen ese número en el teléfono o el DNI.
    const byNumber = await api("branch").get(`/customers?number=${real.customerNumber}`);
    expect(byNumber.body.items.map((c: { id: string }) => c.id)).toEqual([real.id]);
    expect((await api("branch").patch(`/customers/${real.id}`, { businessName: "Ruiz Gráfica" })).body).toMatchObject({ businessName: "Ruiz Gráfica" });
    expect((await api("branch").post(`/customers/${real.id}/emails`, { email: "carla5@correo.test" })).status).toBe(201);
    const added = await api("branch").post(`/customers/${real.id}/emails`, { email: "carla5b@correo.test" });
    expect(added.status).toBe(201);
    const emailId = added.body.emails.find((e: { email: string }) => e.email === "carla5b@correo.test").id;
    expect((await api("branch").delete(`/customers/${real.id}/emails/${emailId}`)).status).toBe(200);
    expect((await api("branch").get(`/customers/${real.id}/matches`)).status).toBe(200);
    expect((await api("branch").delete(`/customers/${real.id}`)).status).toBe(403);
    expect((await api("branch").post(`/customers/${real.id}/block`, { reason: "No paga" })).status).toBe(403);
    expect((await api("branch").post("/customers", newCustomer(9))).status).toBe(403);
  });

  it("D-195, D-203: solo se une con otra ficha activa; producción no puede", async () => {
    const { real, pending } = await duplicate(3);
    const blocked = await prisma.customer.create({
      data: { status: "BLOCKED", firstName: "Bloq", lastName: "Ueado" },
    });
    expect((await api("production").post(`/customers/${pending.id}/merge`, { into: real.id })).status).toBe(
      403,
    );
    expect((await api("attention").post(`/customers/${pending.id}/merge`, { into: pending.id })).status).toBe(
      400,
    );
    expect((await api("attention").post(`/customers/${pending.id}/merge`, {})).status).toBe(400);
    // D-203: se une con una ficha activa, nunca con un alta pendiente.
    expect((await api("attention").post(`/customers/${real.id}/merge`, { into: pending.id })).status).toBe(
      422,
    );
    expect((await api("attention").post(`/customers/${pending.id}/merge`, { into: blocked.id })).status).toBe(
      422,
    );
    expect(
      (await api("attention").post(`/customers/${pending.id}/merge`, { into: "no-existe" })).status,
    ).toBe(404);
  });
});

describe("tableros creados desde el ERP (D-064)", () => {
  it("D-064: el dueño crea un tablero con sus pasos y su casilla; atención no puede", async () => {
    expect((await api("attention").post("/sectors", { name: "TPU / Embroidery" })).status).toBe(403);
    const res = await api("owner").post("/sectors", { name: "TPU / Embroidery", inboxEmail: "TPU@viavinilo.test" });
    expect(res.status).toBe(201);
    expect(res.body.code).toBe("TPU_EMBROIDERY");
    const sector = await prisma.sector.findUniqueOrThrow({ where: { code: "TPU_EMBROIDERY" }, include: { stages: { orderBy: { position: "asc" } } } });
    expect(sector.inboxEmail).toBe("tpu@viavinilo.test");
    expect(sector.stages.map((s) => s.status)).toEqual(["RECEIVED", "QUOTED", "DEPOSIT_RECEIVED", "PRINTED", "READY", "DELIVERED"]);
    // Aparece en el menú y tiene su tablero.
    expect((await api("owner").get("/sectors")).body.map((s: { code: string }) => s.code)).toContain("TPU_EMBROIDERY");
    expect((await api("owner").get("/jobs/board?sector=TPU_EMBROIDERY")).status).toBe(200);
    // No se puede repetir.
    expect((await api("owner").post("/sectors", { name: "tpu embroidery" })).status).toBe(409);
  });

  it("D-207: el dueño le cambia la casilla a un tablero que ya existe; las respuestas no se cuelgan de otro mail y queda auditado", async () => {
    const s = await prisma.sector.create({ data: { code: "CORTES_207", name: "Cortes 207", inboxEmail: "vieja207@viavinilo.test" } });
    await prisma.mailboxState.create({ data: { sectorId: s.id, inboxEmail: s.inboxEmail, uidValidity: 1n, lastUid: 900, lastError: "sin permiso" } });
    const customer = await prisma.customer.create({ data: { status: "ACTIVE", firstName: "Casilla" } });
    const conv = await prisma.conversation.create({ data: { customerId: customer.id } });
    const msg = await prisma.message.create({ data: { conversationId: conv.id, sectorId: s.id, mailUid: 77, direction: "IN", channel: "MAIL", body: "hola" } });
    const mailUid = async () => (await prisma.message.findUniqueOrThrow({ where: { id: msg.id } })).mailUid;
    const row = async () => (await api("owner").get("/sectors/all")).body.find((x: { id: string }) => x.id === s.id);
    expect(await row()).toMatchObject({ inboxEmail: "vieja207@viavinilo.test", inboxError: "sin permiso" });

    expect((await api("attention").patch(`/sectors/${s.id}`, { inboxEmail: "cortes207@viavinilo.test" })).status).toBe(403);
    // Cambiar otra cosa no toca los hilos.
    await api("owner").patch(`/sectors/${s.id}`, { name: "Cortes" });
    expect(await mailUid()).toBe(77);

    expect((await api("owner").patch(`/sectors/${s.id}`, { inboxEmail: " Cortes207@viavinilo.test " })).body.inboxEmail).toBe("cortes207@viavinilo.test");
    // El UID era de la casilla vieja: en la nueva es otro mail y la respuesta se colgaría de otro hilo.
    expect(await mailUid()).toBeNull();
    expect(await row()).toMatchObject({ inboxEmail: "cortes207@viavinilo.test", inboxError: null });
    expect(await prisma.auditLog.findFirst({ where: { entityId: s.id }, orderBy: { createdAt: "desc" } })).toMatchObject({ before: { inboxEmail: "vieja207@viavinilo.test" }, after: { inboxEmail: "cortes207@viavinilo.test" } });

    const taken = await api("owner").patch(`/sectors/${s.id}`, { inboxEmail: "tpu@viavinilo.test" });
    expect(taken.status).toBe(409);
    expect(taken.body.message).toBe("Esa casilla ya la usa otro tablero");
    // De otro dominio no: los clientes de ese dominio pasarían a contar como del equipo.
    const gmail = await api("owner").patch(`/sectors/${s.id}`, { inboxEmail: "cortes207@gmail.com" });
    expect(gmail.status).toBe(400);
    expect(gmail.body.message).toContain("@viavinilo.test");
    expect((await api("owner").post("/sectors", { name: "De Gmail", inboxEmail: "taller@gmail.com" })).status).toBe(400);
    // Vacía: se la saca.
    expect((await api("owner").patch(`/sectors/${s.id}`, { inboxEmail: "" })).body.inboxEmail).toBeNull();
  });

  it("D-064: desactivar un tablero lo saca del menú sin borrarlo; queda en auditoría", async () => {
    const s = await prisma.sector.findUniqueOrThrow({ where: { code: "TPU_EMBROIDERY" } });
    const res = await api("owner").patch(`/sectors/${s.id}`, { active: false });
    expect(res.body.active).toBe(false);
    expect((await api("owner").get("/sectors")).body.map((x: { code: string }) => x.code)).not.toContain("TPU_EMBROIDERY");
    expect((await api("owner").get("/sectors/all")).body.map((x: { code: string }) => x.code)).toContain("TPU_EMBROIDERY");
    expect(await prisma.auditLog.count({ where: { entity: "Sector", entityId: s.id } })).toBe(2);
  });
});
