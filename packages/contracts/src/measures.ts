import { withoutExtension } from "./files";

/**
 * Extrae las medidas que el cliente escribe en el cuerpo del mail (texto libre, SPEC E1.1).
 * No interpreta todo: guarda lo que encuentra para que el operador (y más adelante la revisión
 * automática, I-09) lo compare con el archivo.
 */
export interface DeclaredMeasure {
  /**
   * El texto de la medida. Un par escrito con palabras (D-200) se guarda armado como «ancho x alto», con cada número y
   * su unidad como los escribió el cliente («57cm x 61 cm»): assumePair, checkFile y el cupo de urgencia lo vuelven a
   * leer así.
   */
  raw: string;
  /** Ancho y alto en centímetros, si se pudo deducir la unidad. */
  widthCm?: number;
  heightCm?: number;
  /** Largo suelto ("3 metros"), en centímetros. */
  lengthCm?: number;
}

type Dimension = "width" | "height" | "length";
/** Las palabras que dicen qué medida es un número (D-200). «Altura» es el alto. */
const DIMENSIONS: Record<string, Dimension> = { ancho: "width", alto: "height", altura: "height", largo: "length" };
const LETTER = "a-záéíóúñ";
const WORD = String.raw`(?:${Object.keys(DIMENSIONS).join("|")})(?![${LETTER}])`;
/** Un espacio sin salto de línea. */
const SPACE = String.raw`[^\S\r\n]`;
/** Entre la palabra de antes y el número: con dos puntos ("Ancho:"), el número puede ir en la línea de abajo; sin, no. */
const LABEL_GAP = String.raw`(?:\s*[:=]\s*|${SPACE}*)`;
// La unidad puede venir pegada a la "x" ("153CMX185CM"): por eso no se pide fin de palabra, solo que no siga otra letra.
const UNIT = String.raw`(?<unit>cm|mm|mts?|metros?|m)(?![a-wyzáéíóúñ])`;

// Un número con su unidad, si la tiene, y la palabra que dice qué medida es (D-200):
//  - antes: "ancho: 50cm", "alto 100 cm". Después de "de" no: en "58 cm de ancho 61 cm" el ancho es del 58.
//  - después: "58cm(ancho)", "58 cm de ancho" (o "d ancho"), "58 cm ancho". Suelta y seguida de un número, la palabra
//    es de ese número: en "ancho 58cm, largo 27cm" el largo es del 27.
// La unidad, "(ancho)" y "de ancho" pueden quedar en la línea de abajo, como en un mail cortado ("150cm\nDE ANCHO"). Una
// palabra suelta, no: en "brillo alto\n58 x 100 cm" el alto no es del 58.
// Un número no se corta en el medio: "1.747" no es 1. No se leen "4.022.977", que repite el separador, ni "1/2". En
// "4.091,67" se lee 4.091 y nada más. "1 metro y medio" es 1,5 m.
const NUMBER = String.raw`(?<!\d[.,/]|\d)(?<value>\d+(?<separator>[.,])\d+(?!\k<separator>\d)|\d+(?![.,]\d))(?!\/?\d)`;
const QUANTITY = new RegExp(
  String.raw`(?:(?<![${LETTER}])(?<!\bde?\s+)(?<before>${WORD})${LABEL_GAP})?` +
    String.raw`(?<text>${NUMBER}(?:\s*${UNIT}(?<half>\s+y\s+medi[oa](?![${LETTER}]))?)?)` +
    String.raw`(?:\s*\(\s*(?<paren>${WORD})\s*\)|\s+de?\s+(?<de>${WORD})|${SPACE}*(?<loose>${WORD})(?!${LABEL_GAP}\d))?`,
  "dgi",
);
// "Ancho x alto: 58 x 100 cm" o "Ancho por alto 58 x 100 cm" es un rótulo, no la palabra de cada número: se tapa antes
// de leer. Después de "de" no es rótulo: en "58 cm de ancho y alto 30 cm" cada palabra es de su número.
const LABEL = new RegExp(
  String.raw`(?<![${LETTER}])(?<!\bde?\s+)${WORD}${SPACE}*(?:[x×*/]|(?:y|por)(?=${SPACE}))${SPACE}*${WORD}`,
  "gi",
);

// Entre dos números que forman un par:
//  - sin palabras, una "x": "58 x 30 cm" (D-071);
//  - con la palabra en uno solo, una "x" o "por": "58 cm por 50 cm de largo", "ancho 58 x 30 cm";
//  - con palabra en los dos, también "y", "más", una coma, un punto, "/", "-", ";", una viñeta o nada, aunque sea otra
//    línea.
const TIMES = /^\s*[x×*]\s*$/i;
const TIMES_OR_POR = /^\s*(?:[x×*]|por)\s*$/i;
const JOINER = /^\s*(?:(?:[x×*/,;.•-]|por|y|m[aá]s)\s*)?$/i;

/** Un número del texto con su unidad, si la tiene, y la palabra que dice qué medida es. */
interface Quantity {
  /** Dónde empieza y termina, con la palabra. */
  start: number;
  end: number;
  /** Dónde empieza y termina el número con su unidad. */
  at: number;
  to: number;
  /** El número y la unidad como los escribió el cliente. */
  text: string;
  /** El número sin la unidad ("1.5" si dice "1 metro y medio"). */
  value: string;
  unit?: string;
  dimension?: Dimension;
}

const dimension = (word?: string) => (word ? DIMENSIONS[word.toLowerCase()] : undefined);

/** La palabra de un número. Con una antes y otra distinta después ("58cm ancho 30cm alto": ¿el ancho es del 58 o del 30?), ninguna. */
function dimensionOf(before?: string, after?: string): Dimension | undefined {
  const [b, a] = [dimension(before), dimension(after)];
  return b && a && b !== a ? undefined : (b ?? a);
}

function quantitiesOf(text: string): Quantity[] {
  return [...text.matchAll(QUANTITY)].map((m) => {
    const { before, text: written, value, unit, half, paren, de, loose } = m.groups!;
    const [at, to] = m.indices!.groups!.text!;
    return {
      start: m.index!,
      end: m.index! + m[0].length,
      at,
      to,
      text: written!,
      value: half ? String(Number(value!.replace(",", ".")) + 0.5) : value!,
      unit,
      dimension: dimensionOf(before, paren ?? de ?? loose),
    };
  });
}

/** Un número que dice algo de sí mismo: la unidad o la palabra. */
const labelled = (q: Quantity) => q.unit !== undefined || q.dimension !== undefined;

/** D-200: dos números seguidos, cada uno con unidad o palabra, y entre ellos solo lo que puede unir un par. */
function chained(a: Quantity, b: Quantity, text: string): boolean {
  if (!labelled(a) || !labelled(b)) return false;
  return (a.dimension && b.dimension ? JOINER : TIMES_OR_POR).test(text.slice(a.end, b.start));
}

/** D-200: forman un par por sus palabras si además las palabras son distintas ("80 cm de alto y 90 cm de alto" son dos medidas). */
const pairedByWords = (a: Quantity, b: Quantity, text: string) => a.dimension !== b.dimension && chained(a, b, text);

/**
 * D-200: un par unido solo por una coma, un salto de línea o "y" no vale si otro número con palabra se le pega: no se
 * sabe cuáles van juntos. En "2 m de largo\n10 cm de ancho por 10 cm de alto" el par es el del "por"; en
 * "Largo: 1 m, ancho: 15 cm, alto: 10 cm" ninguno. `free` es el número anterior, si quedó suelto.
 */
function crowded(a: Quantity, b: Quantity, free: Quantity | undefined, next: Quantity | undefined, text: string): boolean {
  if (TIMES_OR_POR.test(text.slice(a.end, b.start))) return false;
  if (free && chained(free, a, text)) return true;
  if (!next || !chained(b, next, text)) return false;
  return TIMES_OR_POR.test(text.slice(b.end, next.start)) || (next.dimension !== a.dimension && next.dimension !== b.dimension);
}

/** El ancho va primero: el que dice «ancho», después el que no dice nada, después el alto o el largo. */
const widthRank = (q: Quantity) => (q.dimension === "width" ? 0 : q.dimension ? 2 : 1);

/** D-200: el par escrito con palabras. Si un lado no tiene unidad y no se puede saber cuál es, no hay par. */
function namedPair(a: Quantity, b: Quantity): DeclaredMeasure | null {
  // TODO(spec): I-40 — con alto y largo, sin ancho («80 cm de alto x 200 cm de largo»), manda el orden escrito.
  const [width, height] = widthRank(b) < widthRank(a) ? [b, a] : [a, b];
  const raw = `${width.text} x ${height.text}`;
  const unit = width.unit ?? height.unit;
  if (!unit) return { raw }; // "145 ancho x 80 largo": la unidad se supone al controlar (D-071)
  const widthCm = sideCm(width, unit);
  const heightCm = sideCm(height, unit);
  return widthCm === null || heightCm === null ? null : { raw, widthCm, heightCm };
}

/**
 * Un lado sin unidad toma la del otro ("58 cm por 25 de alto") si el número solo dice lo mismo (D-071). Si dice otra
 * cosa ("40 de ancho por 1 m de largo" no son 40 metros) o no dice nada ("1 m de ancho x 8 de alto", "2480"), null.
 */
function sideCm(side: Quantity, otherUnit: string): number | null {
  if (side.unit) return cmOf(side.value, side.unit);
  const cm = cmOf(side.value, otherUnit);
  return guessCm(side.value) === cm ? cm : null;
}

/** "58 x 30 cm", "1,20 x 0,80 m": si un solo lado tiene unidad, vale para los dos. Sin unidad, se supone al controlar (D-071). */
function timesPair(a: Quantity, b: Quantity, raw: string): DeclaredMeasure {
  const unit = a.unit ?? b.unit;
  return unit ? { raw, widthCm: cmOf(a.value, a.unit ?? unit), heightCm: cmOf(b.value, b.unit ?? unit) } : { raw };
}

/** Una medida leída del texto. `worded`: un par armado por las palabras (D-200). */
interface Reading {
  measure: DeclaredMeasure;
  worded?: boolean;
}

/** El par que forma un número con el siguiente, si forman uno. */
function pairOf(a: Quantity, b: Quantity, free: Quantity | undefined, next: Quantity | undefined, text: string): Reading | null {
  if (pairedByWords(a, b, text)) {
    if (crowded(a, b, free, next, text)) return null;
    // Si las palabras arman el par pero no se sabe la unidad de un lado, tampoco vale como "x": sería el mismo error.
    const measure = namedPair(a, b);
    return measure && { measure, worded: true };
  }
  return TIMES.test(text.slice(a.to, b.at)) ? { measure: timesPair(a, b, text.slice(a.at, b.to)) } : null;
}

/** Un número con su unidad, en centímetros. */
function cmOf(value: string, unit: string): number {
  const n = Number(value.replace(",", "."));
  const u = unit.toLowerCase();
  if (u === "cm") return round(n);
  if (u === "mm") return round(n / 10);
  return round(n * 100); // m, mt, mts, metro, metros
}

const round = (n: number) => Math.round(n * 100) / 100;

/**
 * `keepRepeats` (D-202): la misma medida escrita dos veces cuenta dos veces. En el mail se repite en el asunto y en el
 * cuerpo; en la medida que corrige el taller, repetida son dos piezas.
 */
export function extractMeasures(text: string, { keepRepeats = false }: { keepRepeats?: boolean } = {}): DeclaredMeasure[] {
  const plain = text.replace(LABEL, (label) => " ".repeat(label.length));
  const readings = read(quantitiesOf(plain), plain);
  const found = readings.map((r) => r.measure);
  const worded = readings.filter((r) => r.worded).map((r) => r.measure);
  const measures = readings.filter((r) => !repeatsWorded(r, worded, found)).map((r) => r.measure);
  return keepRepeats ? measures : withoutRepeats(measures);
}

/** Lee los números en orden: cada uno forma par con el siguiente o queda suelto (se guarda si tiene unidad). */
function read(quantities: Quantity[], text: string): Reading[] {
  const readings: Reading[] = [];
  let free: Quantity | undefined;
  for (let i = 0; i < quantities.length; i++) {
    const [a, b] = [quantities[i]!, quantities[i + 1]];
    const pair = b ? pairOf(a, b, free, quantities[i + 2], text) : null;
    free = pair ? undefined : a;
    if (pair) {
      readings.push(pair);
      i++; // el número siguiente ya es parte del par
    } else if (a.unit) {
      readings.push({ measure: { raw: a.text, lengthCm: cmOf(a.value, a.unit) } });
    }
  }
  return readings;
}

/**
 * D-200: lo que repite un par escrito con palabras no se guarda otra vez. Antes de D-200 sus números eran largos
 * sueltos y se juntaban con los repetidos; ahora se compara con el par:
 *  - un largo suelto igual a un lado del par: "58 cm de ancho por 731,5 cm de largo (7,315 metros)";
 *  - el par sin unidad, si el mail trae el mismo con unidad: "90 de ancho por 200 de alto" y "90x200cm".
 */
function repeatsWorded({ measure: m, worded: isWorded }: Reading, worded: DeclaredMeasure[], found: DeclaredMeasure[]): boolean {
  if (m.lengthCm !== undefined) return worded.some((p) => p.widthCm === m.lengthCm || p.heightCm === m.lengthCm);
  if (!isWorded || isPair(m)) return false;
  const assumed = assumePair(m.raw);
  return !!assumed && found.some((p) => p.widthCm === assumed.widthCm && p.heightCm === assumed.heightCm);
}

/** La misma medida repetida en el asunto y en el cuerpo se guarda una sola vez. */
function withoutRepeats(found: DeclaredMeasure[]): DeclaredMeasure[] {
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
 * Lo que vale un número escrito sin unidad, según el número (D-071): con decimales y menor a 10 son metros; un entero
 * hasta 3, metros ("1 x 2"); un entero de 10 a 2000, centímetros. Si no encaja (por ejemplo "2481", que son píxeles,
 * o "1.598", que puede ser 1598), null.
 */
function guessCm(value: string): number | null {
  if (/[.,]\d{3}$/.test(value)) return null; // "1.598": ¿1,598 m o 1598?
  const n = Number(value.replace(",", "."));
  const metres = /[.,]/.test(value) ? n < 10 : n <= 3; // "0.58 x 0.40", "1 x 2"
  if (n <= 0) return null;
  if (metres) return round(n * 100);
  return n >= 10 && n <= 2000 ? round(n) : null;
}

const UNITLESS_PAIR = /^\s*(\d+(?:[.,]\d+)?)\s*[x×X*]\s*(\d+(?:[.,]\d+)?)\s*$/;

/** Medida escrita sin unidad ("58x30", "0.58 x 0.40", "1,50 X 40"): se supone la unidad por el número (D-071). */
export function assumePair(raw: string): { widthCm: number; heightCm: number } | null {
  const m = UNITLESS_PAIR.exec(raw);
  if (!m) return null;
  const widthCm = guessCm(m[1]!);
  const heightCm = guessCm(m[2]!);
  return widthCm && heightCm ? { widthCm, heightCm } : null;
}

/**
 * D-202: el alto de una medida sin unidad, supuesto por el número (D-071), aunque el ancho no se pueda suponer
 * («143,427 x 713,07»). Es lo que cuenta el cupo de urgencia (D-151).
 */
export function assumeHeight(raw: string): number | null {
  const m = UNITLESS_PAIR.exec(raw);
  return m ? guessCm(m[2]!) : null;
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
