import { withoutExtension } from "./files";

/**
 * Extrae las medidas que el cliente escribe en el cuerpo del mail (texto libre, SPEC E1.1).
 * No interpreta todo: guarda lo que encuentra para que el operador (y más adelante la revisión
 * automática, I-09) lo compare con el archivo.
 */
export interface DeclaredMeasure {
  raw: string;
  /** Ancho y alto en centímetros, si se pudo deducir la unidad. */
  widthCm?: number;
  heightCm?: number;
  /** Largo suelto ("3 metros"), en centímetros. */
  lengthCm?: number;
}

// La unidad puede venir pegada a la "x" ("153CMX185CM"): por eso no se pide fin de palabra, solo que no siga otra letra.
const UNIT = String.raw`(cm|mm|mts?|metros?|m)(?![a-wyzáéíóúñ])`;
const NUM = String.raw`(\d+(?:[.,]\d+)?)`;
const PAIR = new RegExp(String.raw`${NUM}\s*(?:${UNIT})?\s*[x×X*]\s*${NUM}\s*(?:${UNIT})?`, "gi");
const SINGLE = new RegExp(String.raw`${NUM}\s*${UNIT}`, "gi");

function toCm(value: string, unit: string | undefined): number | undefined {
  const n = Number(value.replace(",", "."));
  if (!Number.isFinite(n) || !unit) return undefined;
  const u = unit.toLowerCase();
  if (u === "cm") return round(n);
  if (u === "mm") return round(n / 10);
  return round(n * 100); // m, mt, mts, metro, metros
}

const round = (n: number) => Math.round(n * 100) / 100;

export function extractMeasures(text: string): DeclaredMeasure[] {
  const found: DeclaredMeasure[] = [];
  const used: [number, number][] = [];

  for (const m of text.matchAll(PAIR)) {
    const [raw, a, unitA, b, unitB] = m;
    // Si solo una de las dos medidas tiene unidad, se asume la misma para ambas ("1,20 x 0,80 m").
    const unit = unitA ?? unitB;
    found.push({ raw: raw.trim(), widthCm: toCm(a!, unitA ?? unit), heightCm: toCm(b!, unitB ?? unit) });
    used.push([m.index!, m.index! + raw.length]);
  }

  for (const m of text.matchAll(SINGLE)) {
    const start = m.index!;
    if (used.some(([s, e]) => start >= s && start < e)) continue;
    found.push({ raw: m[0].trim(), lengthCm: toCm(m[1]!, m[2]) });
  }

  // La misma medida repetida en el asunto y en el cuerpo se guarda una sola vez.
  const seen = new Set<string>();
  return found.filter((m) => {
    const key =
      m.widthCm !== undefined || m.heightCm !== undefined || m.lengthCm !== undefined
        ? `${m.widthCm}|${m.heightCm}|${m.lengthCm}`
        : m.raw.toLowerCase().replace(/\s+/g, "");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Medida escrita sin unidad ("58x30", "0.58 x 0.40", "1,50 X 40"): se supone la unidad por el número
 * (D-071). Con decimales y menor a 10 son metros; un entero de 10 a 2000 son centímetros. Si un número
 * no encaja (por ejemplo "2481×3508", que son píxeles, o "1.598", que puede ser 1598), no se supone nada.
 */
export function assumePair(raw: string): { widthCm: number; heightCm: number } | null {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*[x×X*]\s*(\d+(?:[.,]\d+)?)\s*$/.exec(raw);
  if (!m) return null;
  const guess = (value: string): number | null => {
    if (/[.,]\d{3}$/.test(value)) return null; // "1.598": ¿1,598 m o 1598?
    const n = Number(value.replace(",", "."));
    if (!Number.isFinite(n) || n <= 0) return null;
    if (/[.,]/.test(value)) return n < 10 ? round(n * 100) : n <= 2000 ? round(n) : null;
    if (n <= 3) return n * 100; // "1 x 2": metros
    return n >= 10 && n <= 2000 ? n : null;
  };
  const widthCm = guess(m[1]!);
  const heightCm = guess(m[2]!);
  return widthCm && heightCm ? { widthCm, heightCm } : null;
}

const COPIES_PATTERNS: readonly RegExp[] = [
  /\b(\d{1,5})\s*(?:copias?|unidades?|unid\.?|u\.?)(?![a-záéíóúñ])/i,
  /\b(?:cantidad|cant\.?|copias)\s*[:=]?\s*(\d{1,5})\b/i,
  /(?:cm|mm|mts?|metros?|m)\s*[x×X]\s*(\d{1,5})(?!\s*(?:cm|mm|mts?|metros?|m|[x×X*]|[.,]\d))(?![a-záéíóúñ])/i,
];

/**
 * Cantidad o copias escritas en el mail (D-151): "3 copias", "2 u.", "Cantidad: 5", "58 x 100 cm x 4".
 * Devuelve null si no hay una cantidad válida (>= 1).
 */
export function extractCopies(text: string): number | null {
  for (const re of COPIES_PATTERNS) {
    const m = re.exec(text);
    if (!m) continue;
    const n = Number(m[1]);
    if (Number.isInteger(n) && n >= 1 && n <= 100_000) return n;
  }
  return null;
}

export type CheckMeasure = DeclaredMeasure & { assumed?: boolean };

/** Ancho y alto: una medida con la que se puede controlar el archivo. */
export const isPair = (m: DeclaredMeasure) => !!m.widthCm && !!m.heightCm;

/**
 * Medidas del pedido: las que ya se leyeron al entrar el mail y, si no alcanzan, las que haya en el
 * asunto, el cuerpo, la nota o la descripción. Si el cliente escribió un par sin unidad ("58x30"),
 * se supone la unidad por el número (D-071).
 */
export function measuresOf(specs: unknown, description: string | null, measure?: string | null): CheckMeasure[] {
  const s = (specs ?? {}) as { measures?: unknown; note?: unknown; subject?: unknown; body?: unknown; measureEdited?: unknown };
  // D-086: si el taller corrigió la medida, vale esa y no lo que escribió el cliente.
  if (s.measureEdited === true && measure) return measuresOf({ note: measure }, null);
  const stored = Array.isArray(s.measures) ? (s.measures as DeclaredMeasure[]) : [];
  const text = [s.note, s.subject, s.body, description].filter((x): x is string => typeof x === "string").join("\n");
  const found: CheckMeasure[] = stored.some(isPair) ? stored : [...stored, ...extractMeasures(text)];
  if (found.some(isPair)) return found;
  // Ninguna con unidad: se prueba suponerla. Si quedan varias distintas, checkFile no decide.
  const seen = new Set<string>();
  const assumed: CheckMeasure[] = [];
  for (const m of found) {
    const pair = assumePair(m.raw);
    const key = pair ? `${pair.widthCm}|${pair.heightCm}` : "";
    if (!pair || seen.has(key)) continue;
    seen.add(key);
    assumed.push({ raw: m.raw, ...pair, assumed: true });
  }
  return assumed.length ? assumed : found;
}

/**
 * D-199: las medidas para controlar un archivo. Si el mail no trae una clara, vale la del nombre del archivo
 * («… 0,58x0,52 dorado.png»). Si el taller corrigió la medida (D-086), vale siempre esa.
 */
export function measuresForFile(specs: unknown, description: string | null, measure: string | null, filename: string): CheckMeasure[] {
  const written = measuresOf(specs, description, measure);
  const edited = (specs as { measureEdited?: unknown } | null)?.measureEdited === true;
  if (edited || written.some(isPair)) return written;
  const named = measuresOf({ note: withoutExtension(filename) }, null);
  return named.some(isPair) ? named : written;
}
