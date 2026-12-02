import { z } from "zod";

/**
 * D-141: mensaje al cliente apenas se controla el archivo que mandó, según lo que dio el control
 * automático (D-065). Son tres, y cada uno se prende o apaga solo desde Configuración → Avisos:
 * - "ok": en una primera revisión está bien; le pasamos la cotización.
 * - "review": hay que mirarlo (dudoso, o no se pudo controlar solo); le confirmamos.
 * - "error": tiene un problema claro; que lo mande corregido.
 * Los textos están en customer-notices.ts, con los de los avisos de estado.
 */
export const FILE_CHECK_NOTICE_KINDS = ["ok", "review", "error"] as const;
export type FileCheckNoticeKind = (typeof FILE_CHECK_NOTICE_KINDS)[number];

export const FILE_CHECK_NOTICES_KEY = "file-check-notices";

/** Cómo se llama cada mensaje y cuándo sale, para mostrarlo en Configuración. */
export const FILE_CHECK_NOTICE_INFO: Record<FileCheckNoticeKind, { label: string; when: string }> = {
  ok: { label: "El archivo parece estar bien", when: "El control automático no encontró problemas." },
  review: { label: "El archivo hay que revisarlo", when: "El control dejó dudas o no pudo revisarlo solo (por ejemplo, un archivo que no es imagen ni PDF)." },
  error: {
    label: "El archivo tiene un problema",
    when: "El control encontró un problema claro y el pedido pasó solo a \"Archivo con error\" (paso automático de Administrar tableros). Si ese paso está apagado, va el de revisarlo.",
  },
};

/** Qué mensajes están prendidos. */
export const fileCheckNoticesSchema = z.object({ ok: z.boolean(), review: z.boolean(), error: z.boolean() });
export type FileCheckNotices = z.infer<typeof fileCheckNoticesSchema>;

/** Lo guardado: desde cuándo está prendido cada uno (solo avisa los archivos que llegan desde ahí). Null = apagado. */
const settingSchema = z.object({
  ok: z.string().nullable().catch(null),
  review: z.string().nullable().catch(null),
  error: z.string().nullable().catch(null),
});
export type FileCheckNoticesSetting = z.infer<typeof settingSchema>;
const OFF: FileCheckNoticesSetting = { ok: null, review: null, error: null };

export function parseFileCheckNoticesSetting(value: unknown): FileCheckNoticesSetting {
  const parsed = settingSchema.safeParse(value ?? {});
  return parsed.success ? parsed.data : OFF;
}

export function fileCheckNoticesEnabled(setting: FileCheckNoticesSetting): FileCheckNotices {
  return { ok: setting.ok !== null, review: setting.review !== null, error: setting.error !== null };
}

/** Al prender uno cuenta desde ahora; si ya estaba prendido, conserva desde cuándo. */
export function nextFileCheckNoticesSetting(before: FileCheckNoticesSetting, wanted: FileCheckNotices, now: Date): FileCheckNoticesSetting {
  const next = (k: FileCheckNoticeKind) => (wanted[k] ? (before[k] ?? now.toISOString()) : null);
  return { ok: next("ok"), review: next("review"), error: next("error") };
}

/** El más viejo de los que están prendidos: desde ahí hay eventos que pueden necesitar un mensaje. */
export function earliestFileCheckNotice(setting: FileCheckNoticesSetting): Date | null {
  const dates = FILE_CHECK_NOTICE_KINDS.map((k) => setting[k]).filter((d): d is string => d !== null).map((d) => new Date(d));
  return dates.length ? new Date(Math.min(...dates.map((d) => d.getTime()))) : null;
}

/** "ok" y "error" son lo que dice el control; dudoso o sin poder controlar ("unknown") se revisa a mano. */
export function fileCheckNoticeKind(verdict: string): FileCheckNoticeKind {
  return verdict === "ok" || verdict === "error" ? verdict : "review";
}
