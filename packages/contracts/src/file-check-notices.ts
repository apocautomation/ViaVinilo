import { z } from "zod";

/**
 * D-141: mensaje al cliente apenas se controla el archivo que mandó, según lo que dio el control
 * automático (D-065). Cada uno se prende o apaga solo desde Configuración → Avisos:
 * - "ok": en una primera revisión está bien; le pasamos la cotización.
 * - "review": hay que mirarlo (dudoso, o no se pudo controlar solo); le confirmamos.
 * - "error": tiene un problema claro; que lo mande corregido.
 * - "marked" (D-172): alguien del taller lo pasó a "Archivo con error"; le llega el motivo.
 * Los textos están en customer-notices.ts, con los de los avisos de estado.
 */
/** Lo que dio el control automático del archivo. */
export const FILE_CHECK_VERDICT_KINDS = ["ok", "review", "error"] as const;
export type FileCheckVerdictKind = (typeof FILE_CHECK_VERDICT_KINDS)[number];
/** Los mensajes que se prenden en Configuración: uno por resultado del control y el del taller. */
export const FILE_CHECK_NOTICE_KINDS = [...FILE_CHECK_VERDICT_KINDS, "marked"] as const;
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
  marked: {
    label: "El taller marcó el archivo con error",
    when: "Alguien del taller pasa el pedido a \"Archivo con error\". Le llega el motivo y el detalle que se escribió. Con un motivo de espera, le avisa que el pedido quedó en espera.",
  },
};

/** D-146: por dónde va cada mensaje. Hasta que se elija otra cosa, solo por la app. */
export const NOTICE_CHANNELS = ["app", "mail", "both"] as const;
export type NoticeChannel = (typeof NOTICE_CHANNELS)[number];
export const NOTICE_CHANNEL_LABELS: Record<NoticeChannel, string> = { app: "Por la app (solo a quien la usa)", mail: "Por mail", both: "Por la app y por mail" };
const channelSchema = z.enum(NOTICE_CHANNELS).catch("app");
/** Hasta que se elija otra cosa: los del control, solo por la app; el del taller, por los dos (D-172). */
const DEFAULT_CHANNELS = { ok: "app", review: "app", error: "app", marked: "both" } as const;
const channelsSchema = z
  .object({ ok: channelSchema, review: channelSchema, error: channelSchema, marked: z.enum(NOTICE_CHANNELS).catch("both") })
  .catch(DEFAULT_CHANNELS);

export function noticeChannels(channel: NoticeChannel): { app: boolean; mail: boolean } {
  return { app: channel !== "mail", mail: channel !== "app" };
}

/** Qué mensajes están prendidos y por dónde va cada uno. */
export const fileCheckNoticesSchema = z.object({
  ok: z.boolean(),
  review: z.boolean(),
  error: z.boolean(),
  marked: z.boolean(),
  channels: z.object({ ok: z.enum(NOTICE_CHANNELS), review: z.enum(NOTICE_CHANNELS), error: z.enum(NOTICE_CHANNELS), marked: z.enum(NOTICE_CHANNELS) }),
});
export type FileCheckNotices = z.infer<typeof fileCheckNoticesSchema>;

/** Lo guardado: desde cuándo está prendido cada uno (solo avisa los archivos que llegan desde ahí; null = apagado) y por dónde va. */
const settingSchema = z.object({
  ok: z.string().nullable().catch(null),
  review: z.string().nullable().catch(null),
  error: z.string().nullable().catch(null),
  marked: z.string().nullable().catch(null),
  channels: channelsSchema,
});
export type FileCheckNoticesSetting = z.infer<typeof settingSchema>;
const OFF: FileCheckNoticesSetting = { ok: null, review: null, error: null, marked: null, channels: DEFAULT_CHANNELS };

export function parseFileCheckNoticesSetting(value: unknown): FileCheckNoticesSetting {
  const parsed = settingSchema.safeParse(value ?? {});
  return parsed.success ? parsed.data : OFF;
}

export function fileCheckNoticesEnabled(setting: FileCheckNoticesSetting): FileCheckNotices {
  return { ok: setting.ok !== null, review: setting.review !== null, error: setting.error !== null, marked: setting.marked !== null, channels: setting.channels };
}

/** Al prender uno cuenta desde ahora; si ya estaba prendido, conserva desde cuándo. */
export function nextFileCheckNoticesSetting(before: FileCheckNoticesSetting, wanted: FileCheckNotices, now: Date): FileCheckNoticesSetting {
  const next = (k: FileCheckNoticeKind) => (wanted[k] ? (before[k] ?? now.toISOString()) : null);
  return { ok: next("ok"), review: next("review"), error: next("error"), marked: next("marked"), channels: wanted.channels };
}

/** El más viejo de los del control que están prendidos: desde ahí hay archivos que pueden necesitar un mensaje. */
export function earliestFileCheckNotice(setting: FileCheckNoticesSetting): Date | null {
  const dates = FILE_CHECK_VERDICT_KINDS.map((k) => setting[k]).filter((d): d is string => d !== null).map((d) => new Date(d));
  return dates.length ? new Date(Math.min(...dates.map((d) => d.getTime()))) : null;
}

/** "ok" y "error" son lo que dice el control; dudoso o sin poder controlar ("unknown") se revisa a mano. */
export function fileCheckNoticeKind(verdict: string): FileCheckVerdictKind {
  return verdict === "ok" || verdict === "error" ? verdict : "review";
}
