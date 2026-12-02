import { describe, expect, it } from "vitest";
import { fileCheckNoticeText, noticeText } from "./customer-notices";
import {
  earliestFileCheckNotice,
  fileCheckNoticeKind,
  fileCheckNoticesEnabled,
  nextFileCheckNoticesSetting,
  parseFileCheckNoticesSetting,
} from "./file-check-notices";

const job = { number: 31, sector: { code: "DTF", name: "DTF Textil" }, description: "58 x 100 cm, 2 copias" };

describe("mensaje al controlar el archivo (D-141)", () => {
  it("D-141: bien y con error son lo que dice el control; dudoso o sin poder controlar, se revisa", () => {
    expect(["ok", "error", "review", "unknown"].map(fileCheckNoticeKind)).toEqual(["ok", "error", "review", "review"]);
  });

  it("D-141: los tres textos dicen qué pedido es y qué sigue, con el mismo saludo que los avisos de estado", () => {
    const ok = fileCheckNoticeText("ok", job, { firstName: "Ana" });
    expect(ok.text).toBe("¡Hola Ana! Recibimos tu archivo para el pedido VV-000031 (58 x 100 cm, 2 copias) de DTF Textil. En una primera revisión está todo bien: en breve te pasamos la cotización. Si encontramos algo, te avisamos.");
    expect(fileCheckNoticeText("review", job, { firstName: null }).text).toMatch(/^¡Hola! Recibimos tu archivo .* te confirmamos si está todo bien junto con la cotización\.$/);
    const error = fileCheckNoticeText("error", job, { firstName: "Ana", detail: "Para 58 × 100 cm da 66 dpi; el mínimo es 250.", resent: true });
    expect(error.subject).toBe("Hay que corregir el archivo · VV-000031");
    expect(error.text).toContain("Recibimos el archivo corregido");
    expect(error.text).toContain("Lo recibimos con un problema: Para 58 × 100 cm da 66 dpi; el mínimo es 250. Mandalo corregido");
    const status = noticeText("RECEIVED", { ...job, quotedAmount: null, depositRequired: false, depositAmount: null }, { firstName: "Ana" });
    expect(status.text.startsWith("¡Hola Ana! Recibimos tu archivo para el pedido VV-000031")).toBe(true);
  });

  it("D-141: lo guardado se lee sin romperse; al prender cuenta desde ahora y conserva la fecha si ya estaba prendido", () => {
    expect(parseFileCheckNoticesSetting({ ok: "2026-12-02T10:00:00.000Z", error: 3 })).toEqual({ ok: "2026-12-02T10:00:00.000Z", review: null, error: null });
    expect(parseFileCheckNoticesSetting(null)).toEqual({ ok: null, review: null, error: null });
    const now = new Date("2026-12-02T12:00:00.000Z");
    const next = nextFileCheckNoticesSetting({ ok: "2026-12-02T10:00:00.000Z", review: null, error: "2026-12-01T10:00:00.000Z" }, { ok: true, review: true, error: false }, now);
    expect(next).toEqual({ ok: "2026-12-02T10:00:00.000Z", review: now.toISOString(), error: null });
    expect(fileCheckNoticesEnabled(next)).toEqual({ ok: true, review: true, error: false });
    expect(earliestFileCheckNotice(next)?.toISOString()).toBe("2026-12-02T10:00:00.000Z");
    expect(earliestFileCheckNotice({ ok: null, review: null, error: null })).toBeNull();
  });
});
