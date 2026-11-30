import { z } from "zod";
import { normalizePhone } from "./contact";
import { formatPhone } from "./format";
import type { JobStatus } from "./job-status";
import { defaultPickupBranch, type PickupBranch } from "./pickup";

/**
 * Estados en los que el cliente cancela o modifica su pedido por su cuenta (D-074, D-119): mientras
 * está en cotización o antes. Con la seña paga o ya impreso, no.
 */
export const CUSTOMER_EDITABLE = ["PENDING_SIGNUP", "RECEIVED", "FILE_ERROR", "QUOTED"] as const satisfies readonly JobStatus[];

export type CustomerEditableStatus = (typeof CUSTOMER_EDITABLE)[number];
export const isCustomerEditable = (status: JobStatus): status is CustomerEditableStatus => (CUSTOMER_EDITABLE as readonly JobStatus[]).includes(status);

/** Por qué el cliente ya no puede cancelar (D-119): cada caso le dice qué hacer. */
export type CancelBlock = "DEPOSIT" | "PRINTING" | "DONE";

const BLOCKS: Partial<Record<JobStatus, CancelBlock>> = {
  DEPOSIT_RECEIVED: "DEPOSIT",
  PRINTED: "PRINTING",
  CALENDERING: "PRINTING",
  READY: "DONE",
  DELIVERED: "DONE",
};

/** null: lo puede cancelar (o ya está cancelado). */
export const cancelBlock = (status: JobStatus): CancelBlock | null => BLOCKS[status] ?? null;

/** WhatsApp y teléfono de una sucursal, para los casos que tiene que resolver una persona. */
export const branchContactSchema = z.object({
  whatsapp: z.string().transform((value, ctx) => {
    const phone = normalizePhone(value);
    if (!phone) {
      ctx.addIssue({ code: "custom", message: "Revisá el WhatsApp" });
      return z.NEVER;
    }
    return phone;
  }),
  phone: z.string().trim().min(6, "Revisá el teléfono").max(30),
});
export type BranchContact = z.infer<typeof branchContactSchema>;

export const whatsappUrl = (contact: BranchContact): string => `https://wa.me/${contact.whatsapp.replace(/\D/g, "")}`;

export function cancelBlockedText(block: CancelBlock, contact: BranchContact): string {
  if (block === "DEPOSIT") return `Este pedido ya tiene la seña paga. Para cancelarlo escribinos por WhatsApp al ${formatPhone(contact.whatsapp)}.`;
  if (block === "PRINTING") return `Tu pedido ya está en impresión y no se puede cancelar desde acá. Si necesitás frenarlo, llamanos al ${contact.phone}.`;
  return "Tu pedido ya está hecho, así que no se puede cancelar.";
}

/**
 * Lo que ve el cliente cuando ya no puede cancelar (D-119), con el contacto de la sucursal donde se hace
 * su servicio: WhatsApp si pagó la seña, teléfono si ya está en impresión. null si todavía puede.
 */
export function cancelBlockedFor(status: JobStatus, sectorCode: string, contacts: Record<PickupBranch, BranchContact>) {
  const block = cancelBlock(status);
  if (!block) return null;
  const contact = contacts[defaultPickupBranch(sectorCode)];
  return {
    text: cancelBlockedText(block, contact),
    whatsappUrl: block === "DEPOSIT" ? whatsappUrl(contact) : null,
    phone: block === "PRINTING" ? contact.phone : null,
  };
}

const decimal = z.preprocess((v) => (typeof v === "string" ? v.replace(",", ".") : v), z.coerce.number().positive().max(100_000));

/** "Modificar este pedido" en la app (D-119). Lo que no se manda no cambia. Medidas en cm. */
export const jobEditSchema = z
  .object({
    widthCm: decimal.optional(),
    heightCm: decimal.optional(),
    copies: z.coerce.number().int().min(1).max(100_000).optional(),
    /** Material u opción de impresión del mismo tablero (D-095). */
    variant: z.string().min(1).max(40).optional(),
    note: z.string().trim().min(1).max(800).optional(),
    /** Si viene un archivo: reemplaza a los que tiene el pedido o se suma. */
    fileMode: z.enum(["replace", "add"]).optional(),
  })
  .refine((v) => (v.widthCm === undefined) === (v.heightCm === undefined), { message: "Poné el ancho y el alto", path: ["heightCm"] });
export type JobEditInput = z.infer<typeof jobEditSchema>;

/** Medida en cm como la escribe el formulario de Enviar (D-087): "58 x 100 cm", con coma decimal. */
export const formatMeasureCm = (widthCm: number, heightCm: number): string => {
  const cm = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",");
  return `${cm(widthCm)} x ${cm(heightCm)} cm`;
};

interface EditableJob {
  status: CustomerEditableStatus;
  measure: string | null;
  copies: number | null;
  variant: { id: string; name: string } | null;
}

interface JobEditChanges {
  widthCm?: number;
  heightCm?: number;
  copies?: number;
  variant?: { id: string; name: string };
  note?: string;
  file?: { name: string; mode: "replace" | "add" };
  /** Archivos que tenía el pedido y que el nuevo reemplaza. */
  replacedFiles?: string[];
}

/**
 * Qué hace un cambio del cliente sobre su pedido (D-119). Cambiar medida, copias, material o archivo
 * cambia el precio: un pedido cotizado vuelve a "Archivo recibido" para cotizarlo de nuevo. Con archivo o
 * medida nuevos, el control automático se hace otra vez, y un pedido con error vuelve a "Archivo recibido".
 * Una aclaración sola no lo mueve. `changes` vacío: no cambió nada.
 */
export function planJobEdit(job: EditableJob, edit: JobEditChanges) {
  const measure = edit.widthCm !== undefined && edit.heightCm !== undefined ? formatMeasureCm(edit.widthCm, edit.heightCm) : null;
  const newMeasure = measure !== null && measure !== job.measure ? measure : null;
  const newCopies = edit.copies !== undefined && edit.copies !== job.copies ? edit.copies : null;
  const newVariant = edit.variant && edit.variant.id !== job.variant?.id ? edit.variant : null;
  const replaced = edit.replacedFiles?.length ? ` (reemplaza a ${edit.replacedFiles.join(", ")})` : "";
  const changes = [
    newMeasure && `Medida: ${newMeasure}`,
    newCopies !== null && `Copias: ${newCopies}`,
    newVariant && `Opción de impresión: ${newVariant.name}`,
    edit.file && (edit.file.mode === "replace" ? `Archivo nuevo: ${edit.file.name}${replaced}` : `Archivo sumado: ${edit.file.name}`),
    edit.note && `Aclaración: ${edit.note}`,
  ].filter((c): c is string => typeof c === "string");
  const recheckFile = Boolean(edit.file || newMeasure);
  const repriced = recheckFile || newCopies !== null || newVariant !== null;
  const nextStatus = (job.status === "QUOTED" && repriced) || (job.status === "FILE_ERROR" && recheckFile) ? "RECEIVED" : job.status;
  return { nextStatus, measure: newMeasure, recheckFile, changes };
}
