import { z } from "zod";
import { parseSetting } from "./customer-actions";
import type { JobStatus } from "./job-status";

/**
 * D-148 / D-151: servicio de urgencia (+30%).
 * El cupo es global en metros lineales en curso: se ocupa al entrar el urgente y se libera al
 * pasar a "Terminado, listo para retirar" (READY), "Entregado" (DELIVERED) o "Cancelado" (CANCELLED).
 */
export const URGENT_SURCHARGE_PERCENT = 30;
export const URGENT_SERVICE_LABEL = `Servicio de urgencia (+${URGENT_SURCHARGE_PERCENT}%)`;
export const URGENT_TAG = `Urgente +${URGENT_SURCHARGE_PERCENT}%`;

export const URGENCY_QUOTA_KEY = "urgency-quota";
export const URGENCY_FREE_STATUSES = ["READY", "DELIVERED", "CANCELLED"] as const satisfies readonly JobStatus[];

const SALTA_TZ = "America/Argentina/Salta";
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const METER_PRECISION = 10_000;

const timeField = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? null : v),
  z.string().regex(HHMM, "Escribí la hora como HH:MM").nullable().default(null),
);

const toMinutes = (hhmm: string): number => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

function checkTimeRange(
  from: string | null,
  to: string | null,
  path: "weekdayTo" | "saturdayTo",
  ctx: z.RefinementCtx,
): void {
  if ((from === null) !== (to === null)) {
    ctx.addIssue({ code: "custom", path: [path], message: "Completá desde y hasta" });
    return;
  }
  if (from && to && toMinutes(from) >= toMinutes(to)) {
    ctx.addIssue({ code: "custom", path: [path], message: "La hora de cierre tiene que ser posterior a la de inicio" });
  }
}

export const urgencyQuotaSchema = z
  .object({
    /** Cupo global de metros en curso. 0 = servicio de urgencia bloqueado. */
    maxMeters: z.coerce.number().min(0, "El cupo no puede ser negativo").max(10_000, "El cupo es demasiado alto"),
    /** Ventana horaria de lunes a viernes (HH:MM en Salta). Ambos null = sin límite horario. */
    weekdayFrom: timeField,
    weekdayTo: timeField,
    /** Si los sábados se acepta urgencia (cuando hay ventana horaria configurada). */
    saturdayEnabled: z.boolean().default(false),
    saturdayFrom: timeField,
    saturdayTo: timeField,
    /**
     * D-153: cupo propio de cada tablero (código del sector). Un tablero sin cupo propio usa `maxMeters`.
     * Vacío o null en el formulario = usar el general.
     */
    bySector: z
      .record(z.string(), z.union([z.literal(""), z.null(), z.coerce.number().min(0, "El cupo no puede ser negativo").max(10_000, "El cupo es demasiado alto")]))
      .default({})
      .transform((all) => Object.fromEntries(Object.entries(all).filter((e): e is [string, number] => typeof e[1] === "number"))),
  })
  .superRefine((v, ctx) => {
    checkTimeRange(v.weekdayFrom, v.weekdayTo, "weekdayTo", ctx);
    checkTimeRange(v.saturdayFrom, v.saturdayTo, "saturdayTo", ctx);
    if (v.saturdayEnabled && v.weekdayFrom && (!v.saturdayFrom || !v.saturdayTo)) {
      ctx.addIssue({ code: "custom", path: ["saturdayTo"], message: "Indicá el horario de los sábados" });
    }
  });

export type UrgencyQuotaSetting = z.infer<typeof urgencyQuotaSchema>;

export const DEFAULT_URGENCY_QUOTA: UrgencyQuotaSetting = {
  maxMeters: 20,
  weekdayFrom: null,
  weekdayTo: null,
  saturdayEnabled: false,
  saturdayFrom: null,
  saturdayTo: null,
  bySector: {},
};

/** D-153: la configuración con el cupo del tablero `sectorCode` como cupo vigente. */
export function quotaForSector(setting: UrgencyQuotaSetting, sectorCode: string): UrgencyQuotaSetting {
  return { ...setting, maxMeters: setting.bySector[sectorCode] ?? setting.maxMeters };
}

export function parseUrgencyQuotaSetting(value: unknown): UrgencyQuotaSetting {
  return parseSetting(value, urgencyQuotaSchema, DEFAULT_URGENCY_QUOTA);
}

/** Redondea metros a 4 decimales (0,1 mm) para evitar ruido de punto flotante. */
export const roundMeters = (meters: number): number => Math.round(meters * METER_PRECISION) / METER_PRECISION;

/** Metros lineales de un pedido a partir de su alto/largo en cm y copias. */
export function linearMetersOf(heightCm: number, copies = 1): number {
  return roundMeters((heightCm * copies) / 100);
}

const UNIT_RE = String.raw`(cm|mm|mts?|metros?|m)(?![a-wyzáéíóúñ])`;
const NUM_RE = String.raw`(\d+(?:[.,]\d+)?)`;
const PAIR_RE = new RegExp(String.raw`${NUM_RE}\s*(?:${UNIT_RE})?\s*[x×X*]\s*${NUM_RE}\s*(?:${UNIT_RE})?`, "gi");
const SINGLE_RE = new RegExp(String.raw`${NUM_RE}\s*${UNIT_RE}`, "gi");

const positiveNumber = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null;

function unitToCm(rawNumber: string, unit: string | undefined): number | null {
  if (!unit) return null;
  const n = positiveNumber(Number(rawNumber.replace(",", ".")));
  if (n === null) return null;
  const u = unit.toLowerCase();
  if (u === "cm") return n;
  if (u === "mm") return n / 10;
  return n * 100;
}

function guessWithoutUnitCm(rawNumber: string): number | null {
  if (/[.,]\d{3}$/.test(rawNumber)) return null;
  const n = positiveNumber(Number(rawNumber.replace(",", ".")));
  if (n === null || n > 2000) return null;
  if (/[.,]/.test(rawNumber)) return n < 10 ? n * 100 : n;
  if (n <= 3) return n * 100;
  return n >= 10 ? n : null;
}

function collectPairCm(text: string): { total: number; spans: [number, number][] } {
  let total = 0;
  const spans: [number, number][] = [];
  for (const m of text.matchAll(PAIR_RE)) {
    const unit = m[4] ?? m[2];
    const cm = unit ? unitToCm(m[3]!, unit) : guessWithoutUnitCm(m[3]!);
    if (cm !== null) total += cm;
    spans.push([m.index!, m.index! + m[0].length]);
  }
  return { total, spans };
}

function collectSingleCm(text: string, spans: readonly [number, number][]): number {
  let total = 0;
  for (const m of text.matchAll(SINGLE_RE)) {
    const start = m.index!;
    if (spans.some(([s, e]) => start >= s && start < e)) continue;
    const cm = unitToCm(m[1]!, m[2]);
    if (cm !== null) total += cm;
  }
  return total;
}

/** Extrae la suma de centímetros lineales (alto/largo) de una cadena de medida libre. */
export function linearCmFromText(text: string | null | undefined): number | null {
  if (!text) return null;
  const pairs = collectPairCm(text);
  const total = pairs.total + collectSingleCm(text, pairs.spans);
  return total > 0 ? total : null;
}

interface SpecsMeasure {
  raw?: unknown;
  heightCm?: unknown;
  lengthCm?: unknown;
}

function measureEntryCm(entry: unknown): number | null {
  if (!entry || typeof entry !== "object") return null;
  const m = entry as SpecsMeasure;
  return positiveNumber(m.heightCm) ?? positiveNumber(m.lengthCm) ?? (typeof m.raw === "string" ? linearCmFromText(m.raw) : null);
}

function specsMeasuresCm(measures: unknown): number | null {
  if (!Array.isArray(measures)) return null;
  let total = 0;
  for (const entry of measures) {
    const cm = measureEntryCm(entry);
    if (cm !== null) total += cm;
  }
  return total > 0 ? total : null;
}

function asSpecsObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/**
 * Metros lineales que ocupa un pedido en el cupo de urgencia (D-151):
 * alto/largo (en cm) × copias ÷ 100. Todos los trabajos chicos suman sus centímetros.
 * Si la medida fue editada en el ERP (`measureEdited`), manda `job.measure`.
 * Devuelve null si el pedido no tiene una medida legible.
 */
export function jobMeters(job: { measure?: string | null; requestedSpecs?: unknown }): number | null {
  const specs = asSpecsObject(job.requestedSpecs);
  const copies = typeof specs.copies === "number" && Number.isFinite(specs.copies) && specs.copies >= 1 ? specs.copies : 1;
  const cm = specs.measureEdited === true ? linearCmFromText(job.measure) : (specsMeasuresCm(specs.measures) ?? linearCmFromText(job.measure));
  return cm !== null ? linearMetersOf(cm, copies) : null;
}

export function quotaLeft(setting: Pick<UrgencyQuotaSetting, "maxMeters">, usedMeters: number): number {
  return Math.max(0, roundMeters(setting.maxMeters - usedMeters));
}

function saltaDayAndMinutes(now: Date): { day: number; minutes: number } {
  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(
    now.toLocaleString("en-US", { timeZone: SALTA_TZ, weekday: "short" }),
  );
  const [h, m] = now
    .toLocaleString("en-GB", { timeZone: SALTA_TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .split(":")
    .map(Number);
  return { day, minutes: h! * 60 + m! };
}

/** Texto legible de la ventana horaria para mostrar en la app y el bot, o null si no hay límite horario. */
export function formatUrgencyHours(setting: UrgencyQuotaSetting): string | null {
  if (!setting.weekdayFrom || !setting.weekdayTo) return null;
  const base = `de lunes a viernes de ${setting.weekdayFrom} a ${setting.weekdayTo}`;
  if (setting.saturdayEnabled && setting.saturdayFrom && setting.saturdayTo) {
    return `${base} y sábados de ${setting.saturdayFrom} a ${setting.saturdayTo}`;
  }
  return base;
}

const inWindow = (minutes: number, from: string | null, to: string | null): boolean =>
  Boolean(from && to && minutes >= toMinutes(from) && minutes < toMinutes(to));

/** Indica si `now` (en hora de Salta) está dentro del horario habilitado para pedir urgencia. */
export function isWithinUrgencyHours(setting: UrgencyQuotaSetting, now: Date): boolean {
  if (!setting.weekdayFrom || !setting.weekdayTo) return true;
  const { day, minutes } = saltaDayAndMinutes(now);
  if (day === 0) return false;
  if (day === 6) return setting.saturdayEnabled && inWindow(minutes, setting.saturdayFrom, setting.saturdayTo);
  return inWindow(minutes, setting.weekdayFrom, setting.weekdayTo);
}

export type UrgencyBlockReason = "ok" | "disabled" | "closed" | "full";

export interface UrgencyAvailability {
  available: boolean;
  reason: UrgencyBlockReason;
  maxMeters: number;
  usedMeters: number;
  leftMeters: number;
  hoursLabel: string | null;
  message: string | null;
}

export const URGENCY_FULL_MESSAGE =
  "Ahora no hay lugar para urgencias. Escribinos por el Chat y vemos qué se puede hacer.";

export function urgencyAvailability(
  setting: UrgencyQuotaSetting,
  usedMeters: number,
  now = new Date(),
): UrgencyAvailability {
  const used = roundMeters(Math.max(0, usedMeters));
  const left = quotaLeft(setting, used);
  const hoursLabel = formatUrgencyHours(setting);
  const base = { maxMeters: setting.maxMeters, usedMeters: used, leftMeters: left, hoursLabel };

  if (setting.maxMeters <= 0) {
    return {
      ...base,
      available: false,
      reason: "disabled",
      leftMeters: 0,
      message: "El servicio de urgencia no está disponible en este momento. Escribinos por el Chat y vemos qué se puede hacer.",
    };
  }
  if (!isWithinUrgencyHours(setting, now)) {
    return {
      ...base,
      available: false,
      reason: "closed",
      message: `El servicio de urgencia se puede pedir ${hoursLabel}. Escribinos por el Chat y vemos qué se puede hacer.`,
    };
  }
  if (left <= 0) {
    return { ...base, available: false, reason: "full", leftMeters: 0, message: URGENCY_FULL_MESSAGE };
  }
  return { ...base, available: true, reason: "ok", message: null };
}

/** Verifica con comparación entera exacta si un pedido entra en los metros restantes. */
export function fitsUrgencyQuota(
  availability: Pick<UrgencyAvailability, "available" | "leftMeters">,
  requestedMeters: number | null,
): boolean {
  if (!availability.available || requestedMeters === null || !Number.isFinite(requestedMeters) || requestedMeters <= 0) {
    return false;
  }
  return Math.round(requestedMeters * METER_PRECISION) <= Math.round(availability.leftMeters * METER_PRECISION);
}

/** "20", "1,5", "0,25" — formato rioplatense sin ceros finales. */
export function formatMeters(meters: number): string {
  const rounded = Math.round(meters * 100) / 100;
  return String(rounded).replace(".", ",");
}
