import { DESTINATION_LABELS, type JobDestination } from "@viavinilo/contracts";

/** Un color de fondo de la tarjeta y qué quiere decir. */
export interface CardColor {
  /** Lo que se pone en la tarjeta de muestra, igual que en la tarjeta de verdad. */
  sample: { destination: JobDestination; highlight?: "urgent" | "effect" };
  name: string;
  meaning: string;
}

/** El color de cada destino (D-162), como está en globals.css. Es total: un destino nuevo no compila sin su color. */
const DESTINATION_COLORS: Record<JobDestination, string> = { chile: "Naranja", "san-juan": "Azul", envio: "Violeta" };
const DESTINATION_MEANING = (d: JobDestination) => (d === "envio" ? "Va por envío." : `Se entrega en ${DESTINATION_LABELS[d]}.`);

/**
 * D-179: la guía de colores del tablero (el botón «!»). Primero los que tapan a los demás (D-166), después
 * el de cada sucursal y el de envío (D-162).
 */
export const CARD_COLORS: readonly CardColor[] = [
  { sample: { destination: "chile", highlight: "urgent" }, name: "Rojo", meaning: "Urgente. Tapa a todos los otros colores." },
  { sample: { destination: "chile", highlight: "effect" }, name: "Verde", meaning: "Efecto especial de DTF Textil: cualquier opción que no sea Normal (Glitter, Dorado…)." },
  ...(Object.keys(DESTINATION_COLORS) as JobDestination[]).map((d) => ({ sample: { destination: d }, name: DESTINATION_COLORS[d], meaning: DESTINATION_MEANING(d) })),
];
