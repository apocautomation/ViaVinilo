import { describe, expect, it } from "vitest";
import { fileCheckNoticeText, markedErrorNoticeText, noticeText, receivedNoticeText } from "./customer-notices";
import { fileErrorState } from "./file-error";
import {
  earliestFileCheckNotice,
  fileCheckNoticeKind,
  fileCheckNoticesEnabled,
  nextFileCheckNoticesSetting,
  noticeChannels,
  parseFileCheckNoticesSetting,
} from "./file-check-notices";

const APP_ONLY = { ok: "app", review: "app", error: "app", marked: "both" } as const;

const job = { number: 31, sector: { code: "DTF", name: "DTF Textil" }, description: "58 x 100 cm, 2 copias" };

describe("mensaje al controlar el archivo (D-141)", () => {
  it("D-141: bien y con error son lo que dice el control; dudoso o sin poder controlar, se revisa", () => {
    expect(["ok", "error", "review", "unknown"].map(fileCheckNoticeKind)).toEqual(["ok", "error", "review", "review"]);
  });

  it("D-141: los tres textos dicen qué pedido es y qué sigue, con el mismo saludo que los avisos de estado", () => {
    const ok = fileCheckNoticeText("ok", [job], { firstName: "Ana" });
    expect(ok.text).toBe("¡Hola Ana! Recibimos tu archivo para el pedido VV-000031 (58 x 100 cm, 2 copias) de DTF Textil. En una primera revisión está todo bien: en breve te pasamos la cotización. Si encontramos algo, te avisamos.");
    expect(fileCheckNoticeText("review", [job], { firstName: null }).text).toMatch(/^¡Hola! Recibimos tu archivo .* te confirmamos si está todo bien junto con la cotización\.$/);
    const error = fileCheckNoticeText("error", [job], { firstName: "Ana", detail: "Para 58 × 100 cm da 66 dpi; el mínimo es 250.", resent: true });
    expect(error.subject).toBe("Hay que corregir el archivo · VV-000031");
    expect(error.text).toContain("Recibimos el archivo corregido");
    expect(error.text).toContain("Lo recibimos con un problema: Para 58 × 100 cm da 66 dpi; el mínimo es 250. Mandalo corregido");
    const status = noticeText("RECEIVED", { ...job, quotedAmount: null, depositRequired: false, depositAmount: null }, { firstName: "Ana" });
    expect(status.text.startsWith("¡Hola Ana! Recibimos tu archivo para el pedido VV-000031")).toBe(true);
  });

  it("D-204: con la casilla equivocada no pide un archivo corregido: dice qué hacer si es de cada servicio", () => {
    const detail = "Llegó a DTF Textil, pero el asunto dice UV. Si es para DTF UV, mandalo a uv@viavinilo.test.";
    const auto = fileCheckNoticeText("error", [job], { firstName: null, detail, wrongMailbox: true }).text;
    expect(auto).toContain("mandalo a uv@viavinilo.test. Si es para DTF Textil, avisanos por el chat de la app y lo seguimos.");
    expect(auto).not.toContain("corregido");
    const fileError = fileErrorState({ status: "FILE_ERROR", onHold: false, lastError: { note: null, reason: { code: "WRONG_MAILBOX", label: "Casilla equivocada" } } });
    expect(markedErrorNoticeText(job, { firstName: null, fileError }).text).not.toContain("corregido");
  });

  it("D-145: varios pedidos juntos van en un solo mensaje, en plural; de varios tableros, cada uno con el suyo", () => {
    const calandra = (n: number) => ({ number: n, sector: { code: "CALANDRADO", name: "Calandrado" }, description: null });
    const review = fileCheckNoticeText("review", [calandra(2673), calandra(2674), calandra(2675)], { firstName: "José" });
    expect(review.subject).toBe("Recibimos tus archivos · VV-002673, VV-002674, VV-002675");
    expect(review.text).toBe("¡Hola José! Recibimos tus archivos para los pedidos VV-002673, VV-002674 y VV-002675 de Calandrado. Los está revisando el equipo: te confirmamos si está todo bien junto con la cotización.");
    expect(fileCheckNoticeText("ok", [job, calandra(2673)], { firstName: null }).text).toContain("para los pedidos VV-000031 (DTF Textil) y VV-002673 (Calandrado). En una primera revisión están todos bien");
    expect(receivedNoticeText([calandra(1), calandra(2)], { firstName: null, resent: true }).text).toBe("¡Hola! Recibimos los archivos corregidos para los pedidos VV-000001 y VV-000002 de Calandrado. Los revisamos y te pasamos el precio.");
  });

  it("D-141: lo guardado se lee sin romperse; al prender cuenta desde ahora y conserva la fecha si ya estaba prendido", () => {
    expect(parseFileCheckNoticesSetting({ ok: "2026-12-02T10:00:00.000Z", error: 3 })).toEqual({ ok: "2026-12-02T10:00:00.000Z", review: null, error: null, marked: null, channels: APP_ONLY });
    expect(parseFileCheckNoticesSetting(null)).toEqual({ ok: null, review: null, error: null, marked: null, channels: APP_ONLY });
    const now = new Date("2026-12-02T12:00:00.000Z");
    const before = { ok: "2026-12-02T10:00:00.000Z", review: null, error: "2026-12-01T10:00:00.000Z", marked: null, channels: APP_ONLY };
    const next = nextFileCheckNoticesSetting(before, { ok: true, review: true, error: false, marked: false, channels: APP_ONLY }, now);
    expect(next).toEqual({ ok: "2026-12-02T10:00:00.000Z", review: now.toISOString(), error: null, marked: null, channels: APP_ONLY });
    expect(fileCheckNoticesEnabled(next)).toEqual({ ok: true, review: true, error: false, marked: false, channels: APP_ONLY });
    expect(earliestFileCheckNotice(next)?.toISOString()).toBe("2026-12-02T10:00:00.000Z");
    expect(earliestFileCheckNotice({ ok: null, review: null, error: null, marked: "2026-12-02T10:00:00.000Z", channels: APP_ONLY })).toBeNull();
  });

  it("D-146: cada mensaje elige si va por la app, por mail o por los dos; si no se eligió, va por la app", () => {
    const saved = parseFileCheckNoticesSetting({ ok: null, review: null, error: null, channels: { ok: "both", review: "mail", error: "fax" } });
    expect(saved.channels).toEqual({ ok: "both", review: "mail", error: "app", marked: "both" });
    expect(noticeChannels("app")).toEqual({ app: true, mail: false });
    expect(noticeChannels("mail")).toEqual({ app: false, mail: true });
    expect(noticeChannels("both")).toEqual({ app: true, mail: true });
    const next = nextFileCheckNoticesSetting(saved, { ok: false, review: false, error: false, marked: false, channels: { ok: "app", review: "both", error: "mail", marked: "app" } }, new Date());
    expect(next.channels).toEqual({ ok: "app", review: "both", error: "mail", marked: "app" });
  });
});

describe("D-172: aviso cuando el taller marca el archivo con error", () => {
  it("D-172: lo guardado antes de este aviso lo deja apagado y, al prenderlo, va por la app y por mail", () => {
    const old = parseFileCheckNoticesSetting({ ok: "2026-12-02T10:00:00.000Z", review: null, error: null, channels: { ok: "app", review: "app", error: "app" } });
    expect(old.marked).toBeNull();
    expect(old.channels.marked).toBe("both");
  });

  it("D-172: con un motivo de espera dice que el pedido quedó en espera", () => {
    expect(markedErrorNoticeText(job, { firstName: "Ana", fileError: { kind: "hold", reason: "Esperando tela del cliente" } }).subject).toBe("Tu pedido está en espera · VV-000031");
  });

  it("D-172: el texto es el del aviso de 'Archivo con error', con el motivo", () => {
    const { subject, text } = markedErrorNoticeText(job, { firstName: "Ana", fileError: { kind: "file", detail: "Falta sangrado. Dejá 3 mm de cada lado" } });
    expect(subject).toBe("Hay que corregir el archivo · VV-000031");
    expect(text).toContain("tiene un problema: Falta sangrado. Dejá 3 mm de cada lado. Mandalo corregido");
  });
});

describe("D-166: motivos que no son del archivo", () => {
  const quoted = { ...job, quotedAmount: null, depositRequired: false, depositAmount: null };

  it("D-166: un motivo del archivo le pide que lo mande corregido", () => {
    const { subject, text } = noticeText("FILE_ERROR", quoted, { firstName: "Ana", fileError: { kind: "file", detail: "Resolución baja" } });
    expect(subject).toBe("Hay que corregir el archivo · VV-000031");
    expect(text).toContain("tiene un problema: Resolución baja");
  });

  it("D-166: un motivo que no es del archivo dice que el pedido quedó en espera, sin pedir otro archivo", () => {
    const { subject, text } = noticeText("FILE_ERROR", quoted, { firstName: "Ana", fileError: { kind: "hold", reason: "Esperando tela del cliente" } });
    expect(subject).toBe("Tu pedido está en espera · VV-000031");
    expect(text).toContain("quedó en espera: Esperando tela del cliente");
    expect(text).not.toContain("corregido");
  });
});
