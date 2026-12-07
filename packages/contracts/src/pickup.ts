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

/**
 * Lee del mail dónde quiere retirar el cliente ("retiro en la San Juan", "lo busco por la Chile").
 * Solo cuenta si lo dice junto a retirar, buscar o pasar: la dirección de la firma no alcanza.
 * Si nombra las dos o ninguna, devuelve null y lo define el asesor.
 */
export function detectPickupBranch(text: string): PickupBranch | null {
  const t = text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
  const found = new Set<PickupBranch>();
  for (const m of t.matchAll(/\b(retir\w*|busc\w*|paso|pasamos|pasan|pasa)\b[^\n]{0,40}?\b(san juan|chile|centro)\b/g)) {
    found.add(m[2] === "chile" ? "chile" : "san-juan");
  }
  return found.size === 1 ? [...found][0]! : null;
}
