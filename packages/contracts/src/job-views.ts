import type { FileCheck } from "./file-check";
import type { FileErrorState } from "./file-error";
import type { JobStatus } from "./job-status";
import type { JobDestination } from "./pickup";

/**
 * Respuestas de la API de pedidos para el ERP. Son la forma que reciben los frontends; la API las
 * arma en `apps/api/src/jobs`.
 */

export interface SectorRef {
  code: string;
  name: string;
}

export interface MachineRef {
  id: string;
  name: string;
}

/** Material u opción de impresión con su código (D-095). */
export interface VariantRef {
  id: string;
  code: string;
  name: string;
}

/** Motivo de "Archivo con error" que se elige al devolver un pedido. */
export interface FileErrorReason {
  id: string;
  label: string;
}

/** Lo que el tablero muestra del control automático del archivo (D-065, D-071, D-077). */
export type FileCheckSummary = Pick<FileCheck, "verdict" | "detail" | "hint" | "linkNote">;

/** Una tarjeta del tablero de producción (`GET /jobs/board`). */
export interface BoardCard {
  id: string;
  label: string;
  /** D-109: "SET-000002" (código de la opción + número); sin opción, igual al VV-. */
  code: string;
  status: JobStatus;
  /** D-167: `business` es la empresa o marca; el taller la ve junto al nombre de la persona. */
  customer: { id: string; number: number; name: string | null; business: string | null };
  description: string | null;
  measure: string | null;
  quotedAmount: string | null;
  depositRequired: boolean;
  depositAmount: string | null;
  depositPaidAt: string | null;
  /** D-166: en "Archivo con error", el motivo y si es del archivo o en espera; null en los demás pasos. */
  fileError: FileErrorState | null;
  /** D-166: opción de DTF Textil que no es Normal: la tarjeta va con fondo verde. */
  specialEffect: boolean;
  /** D-132: comprobante de pago para revisar (el chat del cliente está "Comprobante recibido"). */
  receiptAt: string | null;
  estimatedReadyAt: string | null;
  /** Sucursal donde retira (D-083). */
  pickupBranch: string | null;
  /** D-162: el taller lo marcó para enviar. */
  shipping: boolean;
  /** D-162: sucursal o envío; da el color de la tarjeta. */
  destination: JobDestination;
  fileCount: number;
  /** D-193: todos los archivos ya se descargaron; el botón de la tarjeta va en verde. */
  filesDownloaded: boolean;
  fileCheck: FileCheckSummary | null;
  linkCount: number;
  machine: MachineRef | null;
  material: { id: string; name: string } | null;
  variant: VariantRef | null;
  /** Sub-servicio del pedido (D-082): Látex, Ecosolvente… */
  service: SectorRef | null;
  sameMaterialCount: number;
  /** D-148: el cliente pidió el servicio de urgencia (+30%). */
  urgent: boolean;
  /** D-174: el mensaje del cliente tiene una consulta; se marca hasta que se imprime. */
  question: boolean;
  createdAt: string;
  next: JobStatus | null;
  other: JobStatus[];
  /** Paso al que lleva "Imprimir sin seña" (R-JOB-3, D-152); null si no espera seña. */
  skipDepositTo: JobStatus | null;
  /** D-160: el paso al que vuelve si se avanzó por error; null si no hay. */
  previous: PreviousStep | null;
}

/** Viene con el nombre del paso (que cambia por tablero, D-152) porque el botón del panel lo muestra. */
export interface PreviousStep {
  status: JobStatus;
  label: string;
}

export interface BoardColumn {
  /** Distingue "Cotizado" de "Esperando seña" (D-081): las dos son del estado QUOTED. */
  key: string;
  status: JobStatus;
  label: string;
  cards: BoardCard[];
}

export interface Board {
  sector: SectorRef;
  machines: MachineRef[];
  /** Sub-servicios del tablero (D-082). */
  services: SectorRef[];
  /** Materiales de los tableros que se ven (D-095). */
  variants: VariantRef[];
  columns: BoardColumn[];
  /** Sucursal (D-133): consulta sin arrastrar, asignar máquina, descargar ni cambiar datos. Entrega con los botones (D-164). */
  readOnly: boolean;
}

/** D-194: un pedido con el que se puede juntar el que está abierto. */
export interface GroupTarget {
  id: string;
  label: string;
  createdAt: string;
  /** Asunto del mail o, si no tiene, la descripción. */
  title: string | null;
  fileCount: number;
}

/** Pedido completo para el panel del tablero (`GET /jobs/:id`, D-079). */
export interface JobDetail {
  id: string;
  /** Sucursal (D-133): no cambia los datos del pedido; entrega con los botones (D-164). */
  readOnly: boolean;
  label: string;
  /** D-109: "SET-000002"; sin opción, igual al VV-. */
  code: string;
  status: JobStatus;
  statusLabel: string;
  /** D-166: el motivo del último error; D-176: con un error del archivo, se le puede volver a pedir. */
  fileError: FileErrorState | null;
  sector: SectorRef;
  /** Tablero y sub-servicios entre los que se puede mover el pedido (D-082). */
  services: SectorRef[];
  /** D-165: otros tableros a los que se puede pasar el pedido (llegó al mail equivocado). Vacío si ya no se puede. */
  boards: SectorRef[];
  /** D-194: otros pedidos por mail del cliente, en este tablero, con los que se puede juntar. Vacío si no hay o ya no se puede. */
  groupTargets: GroupTarget[];
  variant: VariantRef | null;
  variants: VariantRef[];
  customer: { id: string; number: number; name: string | null };
  description: string | null;
  measure: string | null;
  quotedAmount: string | null;
  depositRequired: boolean;
  depositAmount: string | null;
  depositPaidAt: string | null;
  /** D-132: comprobante de pago para revisar. */
  receiptAt: string | null;
  estimatedReadyAt: string | null;
  pickupBranch: string | null;
  shipping: boolean;
  destination: JobDestination;
  fileCheck: FileCheckSummary | null;
  machine: MachineRef | null;
  material: { id: string; name: string } | null;
  /** D-148: el pedido usa servicio de urgencia (+30%). */
  urgent: boolean;
  createdAt: string;
  next: JobStatus | null;
  other: JobStatus[];
  skipDepositTo: JobStatus | null;
  previous: PreviousStep | null;
  requestedSpecs: { subject?: string; body?: string; note?: string } | null;
  externalLinks: string[];
  /** D-193: `downloadedAt` es la primera descarga desde el ERP. */
  files: { id: string; filename: string; sizeBytes: number; purgedAt: string | null; downloadedAt: string | null }[];
  events: {
    id: string;
    toLabel: string;
    user: string | null;
    reason: string | null;
    note: string | null;
    createdAt: string;
  }[];
}

/** Una fila de Ventas → Pedidos (`GET /jobs`). */
export interface JobListItem {
  id: string;
  label: string;
  status: JobStatus;
  statusLabel: string;
  source: string;
  description: string | null;
  measure: string | null;
  quotedAmount: string | null;
  depositRequired: boolean;
  depositPaidAt: string | null;
  estimatedReadyAt: string | null;
  createdAt: string;
  sector: SectorRef;
  customer: {
    id: string;
    customerNumber: number;
    firstName: string | null;
    lastName: string | null;
    businessName: string | null;
  } | null;
}
