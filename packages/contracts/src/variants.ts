import { z } from "zod";
import type { BaseSectorCode } from "./sectors";

/**
 * Opciones de impresión de cada tablero (D-095, D-102): en DTF Textil "Glitter"; en Calandrado la tela
 * ("Jersey Set Premium"). El cliente la elige al mandar el trabajo y el pedido queda con su código
 * ("SET"), que sirve para identificarlo y para agrupar los trabajos del mismo material.
 */
export interface VariantSeed {
  /** Código corto (D-108): letras y números, sin guiones. Va adelante del número en el ERP ("SET-000002"). */
  code: string;
  name: string;
  /** Código del artículo en Tango (D-108). */
  tangoSku?: string;
  /**
   * Ancho del material y ancho útil de impresión, en cm (A4: "21x29,7"). En Gran Formato (D-117) el ancho
   * es la lista de rollos separados por coma ("106, 127, 137, 152"); en UV rígidos (D-118), las medidas de
   * placa ("61x122, 122x244").
   */
  width?: string;
  usableWidth?: string;
}

type Row = [code: string, name: string, tangoSku: string, width: string, usableWidth: string];
/** Vacío = sin dato (la tela del cliente no tiene SKU ni ancho propio). */
const rows = (list: Row[]): VariantSeed[] =>
  list.map(([code, name, tangoSku, width, usableWidth]) => ({
    code,
    name,
    ...(tangoSku ? { tangoSku } : {}),
    ...(width ? { width } : {}),
    ...(usableWidth ? { usableWidth } : {}),
  }));

/**
 * Gran Formato (D-117, Excel "LONAS Y VINILOS" de Ricardo, 26/11): los mismos vinilos y lonas para
 * Látex, Ecosolvente y UV rollo a rollo. Vinieron sin código de Tango ni ancho útil, y con varios anchos
 * de rollo por material (en cm). TODO(spec): I-30, los SKU de Tango y los códigos cortos (los propuse yo).
 */
const VINYL_WIDTHS = "106, 127, 137, 152";
const vinyl = (code: string, name: string): Row => [code, name, "", VINYL_WIDTHS, ""];
const VINYLS: Row[] = [
  vinyl("JBB", "Vinilo Jaspe base blanca"),
  vinyl("JBG", "Vinilo Jaspe base gris"),
  vinyl("JTR", "Vinilo Jaspe transparente"),
  vinyl("JMBB", "Vinilo Jaspe mate base blanca"),
  vinyl("JMBG", "Vinilo Jaspe mate base gris"),
  vinyl("DBB", "Vinilo DPI base blanca"),
  vinyl("DBG", "Vinilo DPI base gris"),
  vinyl("DTR", "Vinilo DPI transparente"),
  vinyl("DMBG", "Vinilo DPI mate base gris"),
  vinyl("LG17BB", "Vinilo LG 1700 base blanca"),
  vinyl("LG17BG", "Vinilo LG 1700 base gris"),
  vinyl("LG17TR", "Vinilo LG 1700 transparente"),
  vinyl("LG17MBB", "Vinilo LG 1700 mate base blanca"),
  vinyl("LG2700", "Vinilo LG 2700 base blanca"),
  vinyl("LG2710", "Vinilo LG 2710 base gris"),
  vinyl("LG2812", "Vinilo LG 2812 transparente"),
  vinyl("LG2710M", "Vinilo LG 2710M mate base gris"),
  vinyl("INF6000", "Vinilo Inflex 6000 base blanca"),
  vinyl("INF6200", "Vinilo Inflex 6200 base gris"),
  vinyl("INF3200", "Vinilo Inflex i3200 bubble free"),
  vinyl("MICRO", "Vinilo microperforado"),
];
/** Rollos de las máquinas rollo a rollo; la de gran formato de Ecosolvente suma los anchos de 1,82 a 3,20 m. */
const ROLL_WIDTHS = "91, 100, 110, 125, 137, 152, 160";
const WIDE_WIDTHS = "182, 200, 220, 250, 320";
const banners = (widths: string): Row[] => [
  ["L13B", "Lona 13 oz brillo", "", widths, ""],
  ["L13M", "Lona 13 oz mate", "", widths, ""],
  ["LBACK", "Lona backlight", "", widths, ""],
];
const WIDE_ONLY_BANNERS: Row[] = [
  ["L8B", "Lona 8 oz brillo", "", "250, 320", ""],
  ["LMESH", "Lona mesh", "", "220, 250, 320", ""],
];
/** Látex y UV rollo a rollo usan los mismos materiales. */
const ROLL_TO_ROLL = rows([...VINYLS, ...banners(ROLL_WIDTHS)]);

/**
 * UV rígidos (D-118, Excel "UV RIGIDO" de Ricardo, 27/11): una opción por material y espesor, con las
 * medidas de placa en cm (el Excel trae las placas de 610x1220 en mm). Sin SKU de Tango ni ancho útil.
 * TODO(spec): I-31, los SKU y los códigos cortos (los propuse yo).
 */
const SHEET_SIZES = "61x61, 61x122, 122x122, 122x244";
const CORRUGATED_SMALL_SIZES = "66x50, 100x100, 100x200";
const HIGH_IMPACT_SIZES = "50x100, 100x100, 100x200";
const sheet = (code: string, material: string, thickness: string, sizes = SHEET_SIZES): Row => [
  code,
  `${material} ${thickness} mm`,
  "",
  sizes,
  "",
];
const UV_RIGID_SHEETS: Row[] = [
  sheet("CORR22", "Corrugado", "2,2", CORRUGATED_SMALL_SIZES),
  sheet("CORR24", "Corrugado", "2,4"),
  sheet("CORR25", "Corrugado", "2,5", CORRUGATED_SMALL_SIZES),
  sheet("CORR3", "Corrugado", "3"),
  sheet("CORR4", "Corrugado", "4"),
  sheet("CORR6", "Corrugado", "6"),
  sheet("CORR7", "Corrugado", "7"),
  sheet("CORR8", "Corrugado", "8"),
  sheet("AI03", "Alto impacto", "0,3", HIGH_IMPACT_SIZES),
  sheet("AI05", "Alto impacto", "0,5", HIGH_IMPACT_SIZES),
  sheet("AI08", "Alto impacto", "0,8", HIGH_IMPACT_SIZES),
  sheet("AI1", "Alto impacto", "1", HIGH_IMPACT_SIZES),
  sheet("AI15", "Alto impacto", "1,5", HIGH_IMPACT_SIZES),
  sheet("AI2", "Alto impacto", "2", HIGH_IMPACT_SIZES),
  sheet("AI3", "Alto impacto", "3", HIGH_IMPACT_SIZES),
  sheet("PVC2", "PVC espumado", "2"),
  sheet("PVC3", "PVC espumado", "3"),
  sheet("PVC5", "PVC espumado", "5"),
  sheet("PVC10", "PVC espumado", "10"),
  sheet("ACT2", "Acrílico transparente", "2"),
  sheet("ACT3", "Acrílico transparente", "3"),
  sheet("ACT5", "Acrílico transparente", "5"),
  sheet("ACB2", "Acrílico blanco traslúcido", "2"),
  sheet("ACB3", "Acrílico blanco traslúcido", "3"),
  sheet("ACB5", "Acrílico blanco traslúcido", "5"),
  sheet("FOAM5", "Foam board", "5"),
];

/** D-166: en DTF Textil la opción Normal es la común; las demás (glitter, dorado, fotoluminiscente…) son efectos especiales. */
const DTF_NORMAL = "NOR";

/** D-166: la tarjeta de un efecto especial de DTF Textil va con fondo verde, para distinguirla. */
export const isSpecialEffect = (sectorCode: string, variantCode: string | null | undefined): boolean =>
  sectorCode === "DTF" && !!variantCode && variantCode !== DTF_NORMAL;

/**
 * Catálogo que pasó Ricardo el 25/11 en los Excel "DETALLE …" (D-108): nombre, ancho, ancho útil y código
 * SKU de Tango, sin precios (se cotiza a mano por ahora). Los códigos cortos los propuse yo a partir del
 * nombre; Ricardo dio de ejemplo SET (Jersey Set) y COOL (Cool Dry Fit). TODO(spec): I-28, confirmar los
 * demás códigos con Ricardo.
 */
export const DEFAULT_SECTOR_VARIANTS: Partial<Record<BaseSectorCode, VariantSeed[]>> = {
  DTF: rows([
    ["NOR", "Normal", "IMDT00004", "60", "58"],
    ["GLI", "Glitter", "IMDT00009", "60", "58"],
    ["DOR", "Dorado", "IMDT00011", "60", "58"],
    ["PLA", "Plateado", "IMDT00010", "60", "58"],
    ["FOTO", "Fotoluminiscente", "IMDT00012", "60", "58"],
    ["CCH", "Color change", "IMDT00013", "60", "58"],
    ["PLS", "Plata sólida", "IMDT00028", "60", "58"],
  ]),
  DTF_UV: rows([["UVN", "Normal", "IMDT00032", "60", "58"]]),
  CALANDRADO: rows([
    ["ACET", "Acetato", "TECA00003", "160", "155"],
    ["BAN70", "Bandera 70 gr", "TECA00039", "150", "145"],
    ["BAN100", "Bandera 100 gr", "TECA00040", "160", "155"],
    ["CAS", "Cas Premium", "TECA00028", "160", "155"],
    ["CIRE", "Cire", "TECA00019", "150", "145"],
    ["CORDE", "Corderito", "TECA00044", "160", "155"],
    ["CORDU", "Cordura", "TECA00016", "135", "130"],
    ["COOL", "Cool Dry Fit", "TECA00002", "160", "155"],
    ["DEPF", "Deportivo frizado", "TECA00006", "160", "155"],
    ["DEPSF", "Deportivo sin friza", "TECA00005", "150", "145"],
    ["FIBV", "Fibra vinílica", "TECA00041", "120", "115"],
    ["FIFA", "FIFA - AFA", "TECA00034", "160", "155"],
    ["SET", "Jersey Set Premium", "TECA00001", "160", "155"],
    ["KET", "Ketten", "TECA00007", "160", "155"],
    ["LYC", "Lycra", "TECA00009", "160", "155"],
    ["MESH", "Mesh", "TECA00035", "150", "145"],
    ["MESSI", "Messi", "TECA00031", "160", "155"],
    ["MELAS", "Microelastic", "TECA00037", "150", "145"],
    ["MFIB", "Microfibra", "TECA00012", "150", "145"],
    ["MODAL", "Modal", "TECA00014", "160", "155"],
    ["NBA", "NBA", "TECA00036", "160", "155"],
    ["NIKE", "Nike", "TECA00045", "160", "155"],
    ["PANC", "Panal calado", "TECA00042", "160", "155"],
    ["PANA", "Panal de abeja", "TECA00029", "160", "155"],
    ["PIQ", "Piquet deportivo", "TECA00023", "160", "155"],
    ["PIXEL", "Pixel doble rebote", "TECA00038", "160", "155"],
    ["POLAR", "Polar", "TECA00008", "160", "155"],
    ["POLAP", "Polar antipeeling", "TECA00043", "160", "155"],
    ["RASO", "Raso", "TECA00020", "150", "145"],
    ["SILV", "Silver", "TECA00018", "150", "145"],
    ["SETMF", "Set de microfibra premium", "TECA00027", "160", "155"],
    ["SOFT", "Soft shell", "TECA00032", "160", "155"],
    ["SPUN", "Spun", "TECA00004", "160", "155"],
    ["TAF", "Tafeta", "TECA00013", "150", "145"],
    ["TOA", "Toalla", "TECA00015", "150", "145"],
    ["TROP", "Tropical", "TECA00010", "150", "145"],
    ["TUCK", "Tucker", "TECA00017", "150", "145"],
    ["MPOC", "Modelo POC set de microfibra", "TECA00024", "160", "155"],
    ["MSET", "Modelo Jersey Set", "TECA00025", "160", "155"],
    // D-113 (Verónica): la tela que trae el cliente se imprime aparte, no se junta con la de Via Vinilo.
    ["TCLI", "Tela del cliente", "", "", ""],
  ]),
  SUBLIMACION: rows([
    ["P80A160", "Papel 80 gr (160 cm)", "IMSU00018", "160", "157"],
    ["P35", "Papel 35 gr", "IMSU00021", "160", "157"],
    ["P80A110", "Papel 80 gr (110 cm)", "IMSU00005", "110", "108"],
    ["A4", "A4", "IMSU00004", "21x29,7", "20x28"],
  ]),
  LATEX: ROLL_TO_ROLL,
  ECOSOLVENTE: rows([...VINYLS, ...banners(`${ROLL_WIDTHS}, ${WIDE_WIDTHS}`), ...WIDE_ONLY_BANNERS]),
  UV_ROLLO: ROLL_TO_ROLL,
  UV_RIGIDOS: rows(UV_RIGID_SHEETS),
};

const code = z
  .string()
  .trim()
  .toUpperCase()
  // D-108: sin guiones, para que "SET-000002" se lea sin ambigüedad (código + número).
  .regex(/^[A-Z][A-Z0-9]{1,9}$/, "El código va en mayúsculas y números, sin espacios ni guiones (ej.: SET)");
const name = z.string().trim().min(2, "Poné el nombre").max(40);
const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional();

/** D-117: un material puede venir en varios anchos de rollo ("91, 100, 110, … 320"). */
export const VARIANT_WIDTH_MAX = 80;
export const createVariantSchema = z.object({ code, name, tangoSku: optional(30), width: optional(VARIANT_WIDTH_MAX), usableWidth: optional(20) });
export const updateVariantSchema = z
  .object({
    code,
    name,
    active: z.boolean(),
    sortOrder: z.number().int().min(0).max(999),
    tangoSku: optional(30),
    width: optional(VARIANT_WIDTH_MAX),
    usableWidth: optional(20),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "No hay cambios para guardar");

/** Palabras que no alcanzan para decir que el cliente eligió esa opción ("tamaño normal"). */
const GENERIC = new Set(["normal", "comun", "estandar", "standard", "clasico"]);
const plain = (t: string) =>
  t
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/**
 * Qué opción nombra un mail (D-095): por el código ("SET") o por el nombre ("glitter"). Solo si nombra
 * exactamente una; si nombra varias o ninguna, null y la elige el taller. D-108: gana la frase más
 * completa, así "polar antipeeling" no es también "polar" ni "set de microfibra premium" es "set".
 * D-199: en el nombre de un archivo el código no cuenta ("foto 1.png" no es Fotoluminiscente): `byCode: false`.
 */
export function detectVariant<T extends { id: string; code: string; name: string }>(text: string, variants: readonly T[], opts: { byCode?: boolean } = {}): string | null {
  const t = ` ${plain(text).replace(/[^a-z0-9-]+/g, " ")} `;
  const hits: { id: string; phrase: string }[] = [];
  for (const v of variants) {
    const n = plain(v.name).replace(/[^a-z0-9]+/g, " ").trim();
    const c = plain(v.code);
    if (opts.byCode !== false && t.includes(` ${c} `)) hits.push({ id: v.id, phrase: c });
    if (!GENERIC.has(n) && n.length >= 3 && t.includes(` ${n} `)) hits.push({ id: v.id, phrase: n });
  }
  const kept = hits.filter((h) => !hits.some((o) => o.id !== h.id && o.phrase !== h.phrase && ` ${o.phrase} `.includes(` ${h.phrase} `)));
  const found = new Set(kept.map((h) => h.id));
  return found.size === 1 ? [...found][0]! : null;
}
