import { z } from "zod";

/**
 * Sucursal donde el cliente retira el pedido (D-083). Los ids son los de la Ayuda (`help.BRANCHES`).
 * Una camioneta cruza pedidos entre las dos sucursales dos veces por día, así que el cliente puede
 * retirar en cualquiera: lo elige al pedir y el taller lo ve en la tarjeta.
 */
export const PICKUP_BRANCHES = ["chile", "san-juan"] as const;
export type PickupBranch = (typeof PICKUP_BRANCHES)[number];
export const pickupBranchSchema = z.enum(PICKUP_BRANCHES);

/** Como le dicen en Via Vinilo: "la Chile" y "la San Juan". */
export const PICKUP_LABELS: Record<PickupBranch, string> = { chile: "Av. Chile", "san-juan": "San Juan" };

export const isPickupBranch = (v: unknown): v is PickupBranch => typeof v === "string" && (PICKUP_BRANCHES as readonly string[]).includes(v);

/** Servicios que se producen en San Juan. El resto, en Av. Chile. */
export const SAN_JUAN_SECTORS: readonly string[] = ["DTF", "DTF_UV", "TPU"];

/** Sucursal donde se produce cada servicio: DTF Textil, DTF UV y TPU en San Juan; el resto en Av. Chile. */
export function defaultPickupBranch(sectorCode: string): PickupBranch {
  return SAN_JUAN_SECTORS.includes(sectorCode) ? "san-juan" : "chile";
}

/** Sucursal de un pedido (D-133): donde lo retira el cliente o, si no eligió, donde se produce. */
export function jobBranch(job: { pickupBranch: string | null; sectorCode: string }): PickupBranch {
  return isPickupBranch(job.pickupBranch) ? job.pickupBranch : defaultPickupBranch(job.sectorCode);
}

/** D-162: cómo se agrupa el pedido en el tablero: por sucursal, o "envio" si el taller lo marcó para enviar. */
export type JobDestination = PickupBranch | "envio";
export const DESTINATION_LABELS: Record<JobDestination, string> = { ...PICKUP_LABELS, envio: "Envío" };

export function jobDestination(job: { shipping: boolean; pickupBranch: string | null; sectorCode: string }): JobDestination {
  return job.shipping ? "envio" : jobBranch(job);
}

/** D-162: "Envío", "Retira en San Juan" si lo eligió el cliente, o la sucursal donde se produce. */
export function destinationLabel(job: { destination: JobDestination; pickupBranch: string | null }): string {
  if (job.destination === "envio" || !isPickupBranch(job.pickupBranch)) return DESTINATION_LABELS[job.destination];
  return `Retira en ${PICKUP_LABELS[job.pickupBranch]}`;
}

/** Cómo nombran las sucursales en los mails. "Centro" es San Juan, pero es una palabra común. */
const BRANCH_NAMES: Record<string, PickupBranch> = { "san juan": "san-juan", chile: "chile", centro: "san-juan" };
const ANY_BRANCH = String.raw`(?<branch>san juan|chile|centro)\b`;
const NAMED_BRANCH = String.raw`(?<branch>san juan|chile)\b`;
const PICKUP_VERB = String.raw`\b(?:retir\w*|busc\w*|paso|pasamos|pasan|pasa)\b`;
const RETIRE = String.raw`\bretir\w*\b`;
/** Espacios sin pasar a otro renglón. */
const SP = String.raw`[^\S\n]*`;

/**
 * Formas en que el mail dice dónde retira. Después del nombre (D-201) solo cuentan "San Juan" y
 * "Chile" con "retiro": "centro" y "busco"/"pasa" son palabras comunes ("en el centro pasa…").
 */
const PICKUP_PATTERNS: readonly RegExp[] = [
  // D-083: "retiro en la San Juan", "lo paso a buscar por la Chile".
  new RegExp(String.raw`${PICKUP_VERB}[^\n]{0,40}?\b${ANY_BRANCH}`, "g"),
  // D-201: "retiro" justo después del nombre: "San Juan Retiro", "Av. Chile, retiro el jueves".
  new RegExp(String.raw`\b${NAMED_BRANCH}${SP}[,:-]?${SP}${RETIRE}`, "g"),
  // D-201: un renglón que es solo «Sucursal: X» (formularios). Con número atrás es una dirección.
  new RegExp(String.raw`^${SP}sucursal${SP}[:-]${SP}(?:la |av\.? |avenida )?${NAMED_BRANCH}${SP}$`, "gm"),
];

/**
 * Lee del mail dónde quiere retirar el cliente ("retiro en la San Juan", "Sucursal: Av. Chile").
 * Solo cuenta junto a retirar, buscar o pasar, o en un renglón «Sucursal: X»: la dirección de la
 * firma no alcanza. Si nombra las dos o ninguna, devuelve null y lo define el asesor.
 */
export function detectPickupBranch(text: string): PickupBranch | null {
  const t = text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
  const found = new Set<PickupBranch>();
  for (const pattern of PICKUP_PATTERNS) {
    for (const m of t.matchAll(pattern)) found.add(BRANCH_NAMES[m.groups!.branch!]!);
  }
  return found.size === 1 ? [...found][0]! : null;
}
