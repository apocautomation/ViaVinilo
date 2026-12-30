import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Prisma, PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { FILE_CHECK_NOTICES_KEY } from "@viavinilo/contracts";
import { NOTICES_SETTING_KEY } from "../src/bot/reply";
import { FILE_CHECK_SETTING_KEY, processFileChecks } from "../src/file-check";
import { processNotices } from "../src/notices";
import { ingestMail } from "../src/mail/ingest";
import { LocalDiskStorage } from "../src/storage";
import { buildMail } from "./mail-fixtures";
import { startTestDb } from "./test-db";

let prisma: PrismaClient;
let stopDb: () => Promise<void>;
const dir = mkdtempSync(join(tmpdir(), "vv-filecheck-"));
const storage = new LocalDiskStorage(dir);
let sector: { id: string; code: string; name: string; inboxEmail: string | null } & Record<string, unknown>;
const deps = () => ({ prisma, storage, notifier: { async sendSignupInvite() {} } });
let seq = 0;

/** PNG mínimo con ese tamaño en píxeles. */
function png(width: number, height: number): Buffer {
  const b = Buffer.alloc(64);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]).copy(b);
  b.writeUInt32BE(width, 16);
  b.writeUInt32BE(height, 20);
  b[24] = 8;
  b[25] = 6;
  return b;
}
const mail = (text: string, file: Buffer, name = "remera.png") =>
  buildMail({ from: "ana@cliente.test", to: "dtf@viavinilo.test", subject: "Pedido DTF", messageId: `<fc-${++seq}@cliente.test>`, text, attachments: [{ filename: name, content: file, contentType: "image/png" }] });

beforeAll(async () => {
  const db = await startTestDb();
  stopDb = db.stop;
  prisma = new PrismaClient({ datasources: { db: { url: db.url } } });
  sector = await prisma.sector.create({ data: { code: "DTF", name: "DTF", inboxEmail: "dtf@viavinilo.test" } });
  // WRONG_FORMAT (D-199) lo crea la migración.
  await prisma.fileErrorReason.create({ data: { code: "LOW_RESOLUTION", label: "Resolución baja" } });
  await prisma.sectorVariant.createMany({ data: [{ sectorId: sector.id, code: "NOR", name: "Normal" }, { sectorId: sector.id, code: "DOR", name: "Dorado" }, { sectorId: sector.id, code: "GLI", name: "Glitter" }] });
  // Ana usa la app (D-147): le pueden llegar los mensajes "por la app".
  await prisma.customer.create({ data: { status: "ACTIVE", firstName: "Ana", appPasswordHash: "scrypt$test", appPasswordSetAt: new Date(), emails: { create: { email: "ana@cliente.test", isPrimary: true } } } });
});
beforeEach(async () => {
  await prisma.message.deleteMany();
  await prisma.jobEvent.deleteMany();
  await prisma.jobFile.deleteMany();
  await prisma.jobOrder.deleteMany();
  await prisma.appSetting.deleteMany();
  await prisma.outboundEmail.deleteMany();
});
afterAll(async () => {
  await prisma?.$disconnect();
  await stopDb?.();
  rmSync(dir, { recursive: true, force: true });
});

const autoOn = () => prisma.appSetting.create({ data: { key: FILE_CHECK_SETTING_KEY, value: { enabled: true, since: new Date(Date.now() - 60_000).toISOString() } } });

describe("control automático del archivo en el pedido (D-065)", () => {
  it("D-191, D-194: con varios mails juntos no controla solo: lo revisa el equipo y nunca pasa a error", async () => {
    await autoOn();
    const r = await ingestMail(deps(), sector as never, await mail("Medida: 58 x 100 cm", png(1500, 2586)));
    // Lo que deja «Juntar con…» en el pedido que queda (D-194).
    await prisma.jobOrder.update({ where: { id: r.jobId }, data: { requestedSpecs: { body: "x", measures: [], groupedMailIds: ["<otro@cliente.test>"] }, fileCheck: Prisma.DbNull } });
    await processFileChecks(prisma, storage);
    const job = await prisma.jobOrder.findUniqueOrThrow({ where: { id: r.jobId } });
    expect(job.status).toBe("RECEIVED");
    expect(job.fileCheck).toMatchObject({ verdict: "unknown", detail: "Se juntaron 2 mails del cliente en este pedido: revisá cada archivo con su medida." });
  });

  it("D-065: apagado, solo deja la sugerencia en el pedido y no lo mueve", async () => {
    const r = await ingestMail(deps(), sector as never, await mail("Medida: 58 x 100 cm", png(1500, 2586)));
    expect(await processFileChecks(prisma, storage)).toEqual({ checked: 1, errors: 0 });
    const job = await prisma.jobOrder.findUniqueOrThrow({ where: { id: r.jobId! } });
    expect(job.status).toBe("RECEIVED");
    expect(job.fileCheck).toMatchObject({ verdict: "error", reasonCode: "LOW_RESOLUTION", effectiveDpi: 66 });
    // No se vuelve a controlar.
    expect(await processFileChecks(prisma, storage)).toEqual({ checked: 0, errors: 0 });
  });

  it("D-065: prendido, un archivo claramente pixelado pasa solo a 'Archivo con error' con el motivo", async () => {
    await autoOn();
    const r = await ingestMail(deps(), sector as never, await mail("Medida: 58 x 100 cm", png(1500, 2586)));
    expect(await processFileChecks(prisma, storage)).toEqual({ checked: 1, errors: 1 });
    const job = await prisma.jobOrder.findUniqueOrThrow({ where: { id: r.jobId! }, include: { events: { orderBy: { createdAt: "desc" }, include: { reason: true } } } });
    expect(job.status).toBe("FILE_ERROR");
    expect(job.events[0]).toMatchObject({ fromStatus: "RECEIVED", toStatus: "FILE_ERROR", userId: null });
    expect(job.events[0]!.reason?.code).toBe("LOW_RESOLUTION");
    expect(job.events[0]!.note).toContain("da 66 dpi; el mínimo para DTF es 250");
  });

  it("D-168: si el operador lo descargó antes del control, se controla igual y pasa a error desde descargado", async () => {
    await autoOn();
    const r = await ingestMail(deps(), sector as never, await mail("Medida: 58 x 100 cm", png(1500, 2586)));
    await prisma.jobOrder.update({ where: { id: r.jobId! }, data: { status: "DOWNLOADED" } });
    expect(await processFileChecks(prisma, storage)).toEqual({ checked: 1, errors: 1 });
    const job = await prisma.jobOrder.findUniqueOrThrow({ where: { id: r.jobId! }, include: { events: { orderBy: { createdAt: "desc" } } } });
    expect(job.status).toBe("FILE_ERROR");
    expect(job.events[0]).toMatchObject({ fromStatus: "DOWNLOADED", toStatus: "FILE_ERROR" });
  });

  it("D-065: prendido, un archivo bueno o dudoso no se mueve; sin medida no opina", async () => {
    await autoOn();
    const good = await ingestMail(deps(), sector as never, await mail("58 x 100 cm", png(6850, 11811)));
    const doubt = await ingestMail(deps(), sector as never, await mail("58 x 100 cm", png(4000, 6900)));
    const noMeasure = await ingestMail(deps(), sector as never, await mail("va el archivo", png(100, 100)));
    expect(await processFileChecks(prisma, storage)).toEqual({ checked: 3, errors: 0 });
    const verdict = async (id: string) => ((await prisma.jobOrder.findUniqueOrThrow({ where: { id } })).fileCheck as { verdict: string }).verdict;
    expect([await verdict(good.jobId!), await verdict(doubt.jobId!), await verdict(noMeasure.jobId!)]).toEqual(["ok", "review", "unknown"]);
    expect(await prisma.jobOrder.count({ where: { status: "FILE_ERROR" } })).toBe(0);
  });

  it("D-065: el cliente manda el archivo corregido y el mismo pedido vuelve solo a 'Archivo recibido'", async () => {
    await autoOn();
    const first = await ingestMail(deps(), sector as never, await mail("Medida: 58 x 100 cm", png(1500, 2586)));
    await processFileChecks(prisma, storage);
    const raw = await mail("Ahí va corregido", png(6850, 11811), "remera-corregida.png");
    const second = await ingestMail(deps(), sector as never, raw);
    expect(second).toMatchObject({ result: "RESENT", jobId: first.jobId });
    expect(await prisma.jobOrder.count()).toBe(1);
    // El mismo mail leído dos veces no duplica el archivo.
    expect((await ingestMail(deps(), sector as never, raw)).result).toBe("DUPLICATE");
    let job = await prisma.jobOrder.findUniqueOrThrow({ where: { id: first.jobId! }, include: { files: true } });
    expect(job.status).toBe("RECEIVED");
    expect(job.files).toHaveLength(2);
    // D-173: el corregido reemplaza al dañado en el pedido.
    expect(job.files.filter((f) => !f.deletedAt).map((f) => f.filename)).toEqual(["remera-corregida.png"]);
    const back = await prisma.jobEvent.findFirstOrThrow({ where: { jobId: first.jobId!, toStatus: "RECEIVED", fromStatus: "FILE_ERROR" } });
    expect(back.note).toBe("El cliente mandó el archivo corregido por mail. Reemplaza a: remera.png");
    // Se vuelve a controlar con el archivo nuevo y la medida del primer mail: ahora está bien.
    expect(await processFileChecks(prisma, storage)).toEqual({ checked: 1, errors: 0 });
    job = await prisma.jobOrder.findUniqueOrThrow({ where: { id: first.jobId! }, include: { files: true } });
    expect(job.fileCheck).toMatchObject({ verdict: "ok", file: "remera-corregida.png" });
  });

  it("D-171: un archivo para otra medida no corrige el pedido con error: es otro pedido", async () => {
    await autoOn();
    const first = await ingestMail(deps(), sector as never, await mail("Medida: 58 x 100 cm", png(1500, 2586)));
    await processFileChecks(prisma, storage);
    const second = await ingestMail(deps(), sector as never, await mail("Otro trabajo, medida 20 x 30 cm", png(3000, 4000), "logo.png"));
    expect(second.jobId).not.toBe(first.jobId);
    expect((await prisma.jobOrder.findUniqueOrThrow({ where: { id: first.jobId! } })).status).toBe("FILE_ERROR");
  });

  it("D-071: con la medida sin unidad ('58x100') controla igual, pero nunca mueve el pedido solo", async () => {
    await autoOn();
    const r = await ingestMail(deps(), sector as never, await mail("dtf 58x100 para el sábado", png(1500, 2586)));
    expect(await processFileChecks(prisma, storage)).toEqual({ checked: 1, errors: 0 });
    const job = await prisma.jobOrder.findUniqueOrThrow({ where: { id: r.jobId! } });
    expect(job.status).toBe("RECEIVED");
    expect(job.fileCheck).toMatchObject({ verdict: "review", effectiveDpi: 66 });
  });

  it("D-071: sin ninguna medida deja el dato de hasta qué tamaño se puede imprimir", async () => {
    const r = await ingestMail(deps(), sector as never, await mail("Hola, te mando el archivo", png(5709, 9843)));
    await processFileChecks(prisma, storage);
    const job = await prisma.jobOrder.findUniqueOrThrow({ where: { id: r.jobId! } });
    expect(job.fileCheck).toMatchObject({ verdict: "unknown", hint: "Tiene 5709 × 9843 píxeles: alcanza para imprimir hasta 58 × 100 cm a 250 dpi." });
  });

  it("D-071: un PDF se controla por el tamaño de su página", async () => {
    const pdf = Buffer.from(["%PDF-1.4", "1 0 obj", "<< /Type /Page /MediaBox [0 0 1644.09 2834.65] >>", "endobj", ""].join("\n"));
    // En Sublimación el formato es PDF; en DTF tiene que ser PNG (D-199).
    const sublimation = await prisma.sector.create({ data: { code: "SUBLIMACION", name: "Sublimación", inboxEmail: "sublimacion@viavinilo.test" } });
    const r = await ingestMail(deps(), sublimation as never, await mail("Medida: 58 x 100 cm", pdf, "remeras.pdf"));
    await processFileChecks(prisma, storage);
    const job = await prisma.jobOrder.findUniqueOrThrow({ where: { id: r.jobId! } });
    expect(job.fileCheck).toMatchObject({ verdict: "ok", detail: "El PDF mide 58 × 100 cm, lo pedido.", file: "remeras.pdf" });
  });

  it("D-199: en DTF un PDF pasa solo a 'Archivo con error' por formato equivocado; un ZIP o un PDF junto a un PNG, no", async () => {
    await autoOn();
    const wrong = await ingestMail(deps(), sector as never, await mail("Medida: 58 x 100 cm", Buffer.from("%PDF-1.4"), "remeras.pdf"));
    const zipped = await ingestMail(deps(), sector as never, await mail("Medida: 58 x 100 cm", Buffer.from("PK"), "remeras.zip"));
    const both = await ingestMail(deps(), sector as never, await mail("Medida: 58 x 100 cm", Buffer.from("%PDF-1.4"), "muestra.pdf"));
    await prisma.jobFile.create({ data: { jobId: both.jobId!, filename: "remera.png", storageKey: "x/remera.png", sizeBytes: 10n, mime: "image/png", checksum: "x" } });
    expect(await processFileChecks(prisma, storage)).toMatchObject({ errors: 1 });

    const job = await prisma.jobOrder.findUniqueOrThrow({ where: { id: wrong.jobId! }, include: { events: { include: { reason: true } } } });
    expect(job.status).toBe("FILE_ERROR");
    expect(job.fileCheck).toMatchObject({ verdict: "error", reasonCode: "WRONG_FORMAT", detail: "El archivo es PDF. Para DTF tiene que ser PNG con fondo transparente." });
    expect(job.events.at(-1)?.reason?.code).toBe("WRONG_FORMAT");
    for (const id of [zipped.jobId!, both.jobId!]) {
      const other = await prisma.jobOrder.findUniqueOrThrow({ where: { id } });
      expect(other.status).toBe("RECEIVED");
      expect((other.fileCheck as { verdict: string }).verdict).not.toBe("error");
    }
  });

  it("D-199: con un link que se está bajando, un PDF adjunto no es error de formato (el PNG puede venir en el link)", async () => {
    await autoOn();
    const r = await ingestMail(deps(), sector as never, await mail("Medida: 58 x 100 cm https://we.tl/t-abc123", Buffer.from("%PDF-1.4"), "muestra.pdf"));
    await processFileChecks(prisma, storage);
    const job = await prisma.jobOrder.findUniqueOrThrow({ where: { id: r.jobId! } });
    expect(job.externalLinks.length).toBe(1);
    expect(job.status).toBe("RECEIVED");
    expect((job.fileCheck as { reasonCode?: string }).reasonCode).not.toBe("WRONG_FORMAT");
  });

  it("D-199: si el equipo sacó el pedido de 'Archivo con error' porque el cliente lo quiere igual, el formato no lo vuelve a mandar", async () => {
    await autoOn();
    const r = await ingestMail(deps(), sector as never, await mail("Medida: 58 x 100 cm", Buffer.from("%PDF-1.4"), "remeras.pdf"));
    const user = await prisma.user.create({ data: { email: `taller-${seq}@viavinilo.test`, name: "Taller", roles: ["PRODUCTION"] } });
    await prisma.jobOrder.update({ where: { id: r.jobId! }, data: { status: "RECEIVED", fileCheck: Prisma.DbNull } });
    await prisma.jobEvent.create({ data: { jobId: r.jobId!, fromStatus: "FILE_ERROR", toStatus: "RECEIVED", userId: user.id } });
    await processFileChecks(prisma, storage);
    const job = await prisma.jobOrder.findUniqueOrThrow({ where: { id: r.jobId! } });
    expect(job.status).toBe("RECEIVED");
    expect(job.fileCheck).toMatchObject({ verdict: "error", reasonCode: "WRONG_FORMAT" });
  });

  const uvSubject = (to = "dtf@viavinilo.test", subject = "dtf uv 58x100", file = png(6850, 11811)) =>
    buildMail({ from: "ana@cliente.test", to, subject, messageId: `<fc-${++seq}@cliente.test>`, text: "Medida: 58 x 100 cm", attachments: [{ filename: "ana.png", content: file, contentType: "image/png" }] });
  const uvBoard = () =>
    prisma.sector.upsert({ where: { code: "DTF_UV" }, update: {}, create: { code: "DTF_UV", name: "DTF UV", inboxEmail: "uv@viavinilo.test" } });

  it("D-204: si el cliente contesta con otro archivo no vuelve a error por la casilla, y el archivo se controla", async () => {
    await autoOn();
    const { jobId } = await ingestMail(deps(), sector as never, await uvSubject());
    await processFileChecks(prisma, storage);
    const { number } = await prisma.jobOrder.findUniqueOrThrow({ where: { id: jobId! } });
    const again = await ingestMail(deps(), sector as never, await uvSubject("dtf@viavinilo.test", `Re: dtf uv 58x100 VV-${number}`));
    expect(again).toMatchObject({ result: "RESENT", jobId });
    await processFileChecks(prisma, storage);
    const job = await prisma.jobOrder.findUniqueOrThrow({ where: { id: jobId! } });
    expect(job).toMatchObject({ status: "RECEIVED", fileCheck: { verdict: "ok" } });
  });

  it("D-204: el archivo reenviado a la casilla de UV es un pedido nuevo de ese tablero, aunque nombre el anterior", async () => {
    await autoOn();
    const uv = await uvBoard();
    const { jobId } = await ingestMail(deps(), sector as never, await uvSubject());
    await processFileChecks(prisma, storage);
    const first = await prisma.jobOrder.findUniqueOrThrow({ where: { id: jobId! } });
    expect((first.fileCheck as { detail: string }).detail).toContain("mandalo a uv@viavinilo.test.");
    const moved = await ingestMail(deps(), uv as never, await uvSubject("uv@viavinilo.test", `Fwd: Hay que corregir el archivo · VV-${first.number}`));
    expect(moved.jobId).not.toBe(jobId);
    expect(await prisma.jobOrder.findUniqueOrThrow({ where: { id: moved.jobId! } })).toMatchObject({ sectorId: uv.id, status: "RECEIVED" });
    expect((await prisma.jobOrder.findUniqueOrThrow({ where: { id: jobId! } })).status).toBe("FILE_ERROR");
  });

  it("D-204: un pedido que entró por UV y alguien pasó a DTF Textil no va a error", async () => {
    await autoOn();
    const { jobId } = await ingestMail(deps(), (await uvBoard()) as never, await uvSubject("uv@viavinilo.test"));
    await prisma.jobOrder.update({ where: { id: jobId! }, data: { sectorId: sector.id, fileCheck: Prisma.DbNull } });
    await processFileChecks(prisma, storage);
    expect((await prisma.jobOrder.findUniqueOrThrow({ where: { id: jobId! } })).status).toBe("RECEIVED");
  });

  it("D-204: un mail a DTF Textil que dice UV pasa solo a 'Archivo con error', aunque el archivo esté bien; si el equipo lo saca, no vuelve", async () => {
    await autoOn();
    const r = await ingestMail(deps(), sector as never, await uvSubject());
    expect(await processFileChecks(prisma, storage)).toMatchObject({ errors: 1 });
    const job = await prisma.jobOrder.findUniqueOrThrow({ where: { id: r.jobId! }, include: { events: { include: { reason: true } } } });
    expect(job.status).toBe("FILE_ERROR");
    expect(job.fileCheck).toMatchObject({ verdict: "error", reasonCode: "WRONG_MAILBOX" });
    expect(job.events.at(-1)?.reason?.code).toBe("WRONG_MAILBOX");
    expect(job.events.at(-1)?.note).toContain("pero el asunto dice UV");

    const user = await prisma.user.create({ data: { email: `taller-uv-${seq}@viavinilo.test`, name: "Taller", roles: ["PRODUCTION"] } });
    await prisma.jobOrder.update({ where: { id: r.jobId! }, data: { status: "RECEIVED", fileCheck: Prisma.DbNull } });
    await prisma.jobEvent.create({ data: { jobId: r.jobId!, fromStatus: "FILE_ERROR", toStatus: "RECEIVED", userId: user.id } });
    await processFileChecks(prisma, storage);
    expect((await prisma.jobOrder.findUniqueOrThrow({ where: { id: r.jobId! } })).status).toBe("RECEIVED");
  });

  it("D-199: el código de una opción en el nombre del archivo no cuenta («foto 1.png» no es Fotoluminiscente)", async () => {
    await prisma.sectorVariant.upsert({ where: { sectorId_code: { sectorId: sector.id, code: "FOTO" } }, update: {}, create: { sectorId: sector.id, code: "FOTO", name: "Fotoluminiscente" } });
    const r = await ingestMail(deps(), sector as never, await mail("", png(100, 100), "foto 1.png"));
    await processFileChecks(prisma, storage);
    expect((await prisma.jobOrder.findUniqueOrThrow({ where: { id: r.jobId! } })).variantId).toBeNull();
  });

  it("D-199: con el mail vacío, el efecto y la medida salen del nombre del archivo", async () => {
    const r = await ingestMail(deps(), sector as never, await mail("", png(6825, 6189), "ana perez- dtf - 0,58x0,52 - efecto dorado.png"));
    await processFileChecks(prisma, storage);
    const job = await prisma.jobOrder.findUniqueOrThrow({ where: { id: r.jobId! }, include: { variant: true } });
    expect(job.variant?.code).toBe("DOR");
    expect(job.fileCheck).toMatchObject({ verdict: "ok", effectiveDpi: 299 });
  });

  it("D-200: «57cm de ancho x 61 cm de largo» en el mail es la medida con la que se controla el archivo", async () => {
    const body = "Nombre y Apellido: Ana Prueba\nTamaño de Archivo: 57cm de ancho x 61 cm de largo\nCantidad: 1 sola";
    const r = await ingestMail(deps(), sector as never, await mail(body, png(6000, 6500)));
    await processFileChecks(prisma, storage);
    const job = await prisma.jobOrder.findUniqueOrThrow({ where: { id: r.jobId! } });
    expect(job.requestedSpecs).toMatchObject({ measures: [{ widthCm: 57, heightCm: 61 }] });
    expect(job.fileCheck).toMatchObject({ verdict: "ok", effectiveDpi: 267 });
  });

  it("D-200: «40 de ancho por 1 m de largo» no son 40 metros: sin la unidad del ancho no controla solo ni pasa a error", async () => {
    const r = await ingestMail(deps(), sector as never, await mail("Medida: 40 de ancho por 1 m de largo", png(1000, 1000)));
    await processFileChecks(prisma, storage);
    const job = await prisma.jobOrder.findUniqueOrThrow({ where: { id: r.jobId! } });
    expect(job.requestedSpecs).toMatchObject({ measures: [{ raw: "1 m", lengthCm: 100 }] });
    expect(job.fileCheck).toMatchObject({ verdict: "unknown" });
  });

  it("D-199: lo que dice el mail manda sobre el nombre del archivo", async () => {
    const r = await ingestMail(deps(), sector as never, await mail("Va en glitter. Medida: 58 x 100 cm", png(5709, 9843), "viejo dorado 10x10cm.png"));
    await processFileChecks(prisma, storage);
    const job = await prisma.jobOrder.findUniqueOrThrow({ where: { id: r.jobId! }, include: { variant: true } });
    expect(job.variant?.code).toBe("GLI");
    expect(job.fileCheck).toMatchObject({ verdict: "ok", effectiveDpi: 250 });
  });

  it("D-086: si el taller corrigió la medida, el control usa esa y no la que escribió el cliente", async () => {
    // El cliente puso mal la unidad: se lee como 28 m × 50 m y queda para revisar (D-080).
    const r = await ingestMail(deps(), sector as never, await mail("Medida: 28x50 mts", png(3500, 6250)));
    await processFileChecks(prisma, storage);
    const before = await prisma.jobOrder.findUniqueOrThrow({ where: { id: r.jobId! } });
    expect(before.fileCheck).toMatchObject({ verdict: "review" });
    // El taller la corrige a 28 × 50 cm: 3500 px en 28 cm sobra resolución.
    await prisma.jobOrder.update({
      where: { id: r.jobId! },
      data: { measure: "28 x 50 cm", fileCheck: undefined, requestedSpecs: { ...(before.requestedSpecs as object), measureEdited: true } },
    });
    await prisma.$executeRaw`UPDATE "JobOrder" SET "fileCheck" = NULL WHERE id = ${r.jobId!}`;
    expect(await processFileChecks(prisma, storage)).toEqual({ checked: 1, errors: 0 });
    const after = await prisma.jobOrder.findUniqueOrThrow({ where: { id: r.jobId! } });
    expect(after.fileCheck).toMatchObject({ verdict: "ok" });
  });
});

describe("mensaje al cliente según el control del archivo (D-141)", () => {
  const before = () => new Date(Date.now() - 60_000).toISOString();
  const noticesOn = (kinds: Partial<Record<"ok" | "review" | "error", string>> & { channels?: Record<"ok" | "review" | "error", string> }) => prisma.appSetting.create({ data: { key: FILE_CHECK_NOTICES_KEY, value: kinds } });
  const statusNoticesOn = () => prisma.appSetting.create({ data: { key: NOTICES_SETTING_KEY, value: { enabled: true, since: before() } } });
  const sentTexts = async () => (await prisma.message.findMany({ where: { direction: "OUT", subject: "Aviso automático" }, orderBy: { createdAt: "asc" } })).map((m) => m.body);
  const checkAndNotify = async () => {
    await processFileChecks(prisma, storage);
    await processNotices(prisma, { quietMs: 0 });
  };

  it("D-141: archivo bien, con el mensaje prendido: le dice que en primera revisión está bien, por el chat y por mail", async () => {
    await noticesOn({ ok: before(), channels: { ok: "both", review: "app", error: "app" } });
    await ingestMail(deps(), sector as never, await mail("58 x 100 cm", png(6850, 11811)));
    // Antes del control no sale nada: el mensaje habla del archivo ya revisado.
    await processNotices(prisma, { quietMs: 0 });
    expect(await sentTexts()).toHaveLength(0);
    await checkAndNotify();
    const texts = await sentTexts();
    expect(texts).toHaveLength(1);
    expect(texts[0]).toContain("En una primera revisión está todo bien: en breve te pasamos la cotización");
    expect(await prisma.outboundEmail.count({ where: { to: "ana@cliente.test", kind: "file-check-notice" } })).toBe(1);
  });

  it("D-141: cada mensaje se prende solo: con 'bien' prendido, un archivo dudoso no avisa; con 'revisar', sí", async () => {
    await noticesOn({ ok: before() });
    await ingestMail(deps(), sector as never, await mail("58 x 100 cm", png(4000, 6900)));
    await checkAndNotify();
    expect(await sentTexts()).toHaveLength(0);

    await prisma.appSetting.update({ where: { key: FILE_CHECK_NOTICES_KEY }, data: { value: { review: before() } } });
    await ingestMail(deps(), sector as never, await mail("va el archivo", png(100, 100)));
    await checkAndNotify();
    expect(await sentTexts()).toEqual([expect.stringContaining("Lo está revisando el equipo")]);
  });

  it("D-141: con error y el paso automático prendido, un solo mensaje con el problema, aunque los avisos de estado estén prendidos", async () => {
    await autoOn();
    await noticesOn({ error: before() });
    await statusNoticesOn();
    const r = await ingestMail(deps(), sector as never, await mail("Medida: 58 x 100 cm", png(1500, 2586)));
    await checkAndNotify();
    await processNotices(prisma, { quietMs: 0 });
    const texts = await sentTexts();
    expect(texts).toHaveLength(1);
    expect(texts[0]).toMatch(/Lo recibimos con un problema: .*66 dpi.*Mandalo corregido/);
    expect((await prisma.jobOrder.findUniqueOrThrow({ where: { id: r.jobId! } })).status).toBe("FILE_ERROR");
  });

  it("D-141: con error pero sin el paso automático, el pedido sigue en 'Archivo recibido': el mensaje es el de revisar", async () => {
    await noticesOn({ error: before(), review: before() });
    await ingestMail(deps(), sector as never, await mail("Medida: 58 x 100 cm", png(1500, 2586)));
    await checkAndNotify();
    expect(await sentTexts()).toEqual([expect.stringContaining("Lo está revisando el equipo")]);
  });

  it("D-141: con los avisos de estado prendidos, reemplaza el de 'Archivo recibido'; si ese mensaje está apagado, va el de siempre", async () => {
    await noticesOn({ ok: before() });
    await statusNoticesOn();
    await ingestMail(deps(), sector as never, await mail("58 x 100 cm", png(6850, 11811)));
    await processNotices(prisma, { quietMs: 0 });
    await checkAndNotify();
    await ingestMail(deps(), sector as never, await mail("58 x 100 cm", png(4000, 6900)));
    await checkAndNotify();
    const texts = await sentTexts();
    expect(texts).toHaveLength(2);
    expect(texts[0]).toContain("En una primera revisión está todo bien");
    expect(texts[1]).toContain("Lo revisamos y te pasamos el precio");
  });

  it("D-141: un archivo se avisa una sola vez; por link, recién cuando se bajó", async () => {
    await noticesOn({ ok: before(), review: before() });
    const r = await ingestMail(deps(), sector as never, await mail("58 x 100 cm", png(6850, 11811)));
    await checkAndNotify();
    // El taller corrige la medida y el archivo se vuelve a controlar: no se repite el mensaje.
    await prisma.jobOrder.update({ where: { id: r.jobId! }, data: { fileCheck: Prisma.DbNull } });
    await checkAndNotify();
    expect(await sentTexts()).toHaveLength(1);

    const linked = await prisma.jobOrder.create({
      data: { customerId: (await prisma.customer.findFirstOrThrow()).id, sectorId: sector.id, status: "RECEIVED", source: "EMAIL", externalLinks: ["https://wetransfer.test/x"], linksFetchedAt: new Date(), events: { create: { toStatus: "RECEIVED" } } },
    });
    // Se está bajando: el control ya dio "no tiene archivos", pero todavía no se avisa.
    await checkAndNotify();
    expect(await sentTexts()).toHaveLength(1);
    // No se pudo bajar: ahora sí, con el aviso de que lo revisa el equipo.
    await prisma.jobOrder.update({ where: { id: linked.id }, data: { linksNote: "El link venció", fileCheck: Prisma.DbNull } });
    await checkAndNotify();
    expect((await sentTexts())[1]).toContain("Lo está revisando el equipo");
  });

  it("D-145: varios pedidos seguidos del mismo cliente van en un solo mensaje, cuando deja de mandar", async () => {
    await noticesOn({ review: before() });
    for (const size of ["58 x 100 cm", "58 x 120 cm", "58 x 140 cm"]) await ingestMail(deps(), sector as never, await mail(size, png(4000, 6900)));
    await processFileChecks(prisma, storage);
    // Recién llegados: espera por si manda más.
    await processNotices(prisma);
    expect(await sentTexts()).toHaveLength(0);
    // Pasado el rato sin pedidos nuevos, sale uno solo que nombra a los tres.
    await processNotices(prisma, { quietMs: 0 });
    const texts = await sentTexts();
    expect(texts).toHaveLength(1);
    expect(texts[0]).toMatch(/^¡Hola Ana! Recibimos tus archivos para los pedidos VV-\d+, VV-\d+ y VV-\d+ de DTF\. Los está revisando el equipo/);
    expect(await prisma.jobEvent.count({ where: { toStatus: "RECEIVED", notifiedCustomer: false } })).toBe(0);
  });

  it("D-145: con resultados distintos van separados; el de 'con un problema', siempre solo", async () => {
    await autoOn();
    await noticesOn({ ok: before(), review: before(), error: before() });
    for (const [text, file] of [["58 x 100 cm", png(6850, 11811)], ["58 x 100 cm", png(6850, 11811)], ["Medida: 58 x 100 cm", png(1500, 2586)], ["Medida: 58 x 100 cm", png(1500, 2586)]] as const) {
      await ingestMail(deps(), sector as never, await mail(text, file));
    }
    await checkAndNotify();
    const texts = await sentTexts();
    expect(texts.filter((t) => t.includes("están todos bien"))).toHaveLength(1);
    expect(texts.filter((t) => t.includes("Lo recibimos con un problema"))).toHaveLength(2);
    expect(texts).toHaveLength(3);
  });

  it("D-146: 'por la app' no manda mail; 'por mail' manda el mail y no suma un no leído en la app", async () => {
    await noticesOn({ ok: before(), review: before(), channels: { ok: "app", review: "mail", error: "app" } });
    await ingestMail(deps(), sector as never, await mail("58 x 100 cm", png(6850, 11811)));
    await checkAndNotify();
    const appOnly = await prisma.message.findFirstOrThrow({ where: { direction: "OUT", subject: "Aviso automático" } });
    expect(appOnly.channel).toBe("APP");
    expect(await prisma.outboundEmail.count({ where: { kind: "file-check-notice" } })).toBe(0);
    const unreadBefore = (await prisma.conversation.findFirstOrThrow({ where: { id: appOnly.conversationId } })).customerUnread;

    await ingestMail(deps(), sector as never, await mail("va el archivo", png(100, 100)));
    await checkAndNotify();
    const byMail = await prisma.message.findFirstOrThrow({ where: { direction: "OUT", subject: "Aviso automático", body: { contains: "Lo está revisando" } } });
    expect(byMail.channel).toBe("MAIL");
    expect(await prisma.outboundEmail.count({ where: { kind: "file-check-notice" } })).toBe(1);
    expect((await prisma.conversation.findFirstOrThrow({ where: { id: appOnly.conversationId } })).customerUnread).toBe(unreadBefore);
  });

  it("D-147: 'por la app' a un cliente sin la app no escribe nada; con 'app y mail', le llega el mail", async () => {
    await prisma.customer.updateMany({ where: { firstName: "Ana" }, data: { appPasswordHash: null, appPasswordSetAt: null } });
    try {
      await noticesOn({ ok: before(), review: before(), channels: { ok: "app", review: "both", error: "app" } });
      await ingestMail(deps(), sector as never, await mail("58 x 100 cm", png(6850, 11811)));
      await checkAndNotify();
      expect(await sentTexts()).toHaveLength(0);
      expect(await prisma.jobEvent.count({ where: { toStatus: "RECEIVED", notifiedCustomer: false } })).toBe(0);

      await ingestMail(deps(), sector as never, await mail("va el archivo", png(100, 100)));
      await checkAndNotify();
      expect(await sentTexts()).toEqual([expect.stringContaining("Lo está revisando")]);
      expect(await prisma.outboundEmail.count({ where: { kind: "file-check-notice" } })).toBe(1);
    } finally {
      await prisma.customer.updateMany({ where: { firstName: "Ana" }, data: { appPasswordHash: "scrypt$test", appPasswordSetAt: new Date() } });
    }
  });

  it("D-141: apagados, o con archivos que llegaron antes de prenderlos, no avisa nada", async () => {
    await ingestMail(deps(), sector as never, await mail("58 x 100 cm", png(6850, 11811)));
    await checkAndNotify();
    await noticesOn({ ok: new Date(Date.now() + 60_000).toISOString() });
    await ingestMail(deps(), sector as never, await mail("58 x 100 cm", png(6850, 11811)));
    await checkAndNotify();
    expect(await sentTexts()).toHaveLength(0);
  });
});
