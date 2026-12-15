import { z } from "zod";
import { normalizePhone } from "./contact";
import { formatPhone } from "./format";
import type { JobStatus } from "./job-status";
import { defaultPickupBranch } from "./pickup";

/** Por qué el cliente ya no puede cancelar (D-119): cada caso le dice qué hacer. */
export type CancelBlock = "DEPOSIT" | "PRINTING" | "DONE";

/**
 * Qué puede hacer el cliente con su pedido en cada estado. Es total: un estado nuevo no compila hasta
 * decidir qué puede hacer el cliente ahí.
 * - cancel (D-074, D-119): "OPEN" lo cancela solo; si no, por qué ya no (seña paga, en impresión, hecho).
 * - addFile (D-094): todavía se le suma un archivo (clip del chat o mail). D-171, D-177: solo mientras el
 *   taller no lo bajó ni lo cotizó; después, otro archivo es otro pedido.
 * - edit (D-120, D-159): "Modificar pedido" solo en "Archivo recibido". Cotizado ya no: el taller
 *   tendría que estar atento a cambios después de cotizar. D-168: descargado o preparado, tampoco: el
 *   taller ya está armando el archivo. Para el cliente sigue "Archivo recibido".
 * - hide (D-190): "Borrar de mis pedidos" solo cuando ya se entregó.
 * - groupMail (D-191): otro mail del cliente para el mismo tablero se junta con este pedido. Solo mientras
 *   el taller no lo bajó; en "Archivo con error" no, ahí el archivo es el corregido (D-065).
 */
const STAGES: Record<JobStatus, { cancel: "OPEN" | "CANCELLED" | CancelBlock; addFile: boolean; edit: boolean; hide: boolean; groupMail: boolean }> = {
  PENDING_SIGNUP: { cancel: "OPEN", addFile: true, edit: true, hide: false, groupMail: true },
  RECEIVED: { cancel: "OPEN", addFile: true, edit: true, hide: false, groupMail: true },
  // D-171: el taller ya lo bajó; otro archivo es otro pedido.
  DOWNLOADED: { cancel: "OPEN", addFile: false, edit: false, hide: false, groupMail: false },
  PREPARED: { cancel: "OPEN", addFile: false, edit: false, hide: false, groupMail: false },
  FILE_ERROR: { cancel: "OPEN", addFile: true, edit: false, hide: false, groupMail: false },
  // D-177: cotizado o con seña, tampoco: otro archivo es otro pedido.
  QUOTED: { cancel: "OPEN", addFile: false, edit: false, hide: false, groupMail: false },
  DEPOSIT_RECEIVED: { cancel: "DEPOSIT", addFile: false, edit: false, hide: false, groupMail: false },
  PRINTED: { cancel: "PRINTING", addFile: false, edit: false, hide: false, groupMail: false },
  CALENDERING: { cancel: "PRINTING", addFile: false, edit: false, hide: false, groupMail: false },
  READY: { cancel: "DONE", addFile: false, edit: false, hide: false, groupMail: false },
  DELIVERED: { cancel: "DONE", addFile: false, edit: false, hide: true, groupMail: false },
  CANCELLED: { cancel: "CANCELLED", addFile: false, edit: false, hide: false, groupMail: false },
};

const STATUSES = Object.keys(STAGES) as JobStatus[];

/** Estados en los que el cliente cancela su pedido por su cuenta (los "OPEN" de la tabla). */
export const isCustomerCancellable = (status: JobStatus): boolean => STAGES[status].cancel === "OPEN";
export const CUSTOMER_CANCELLABLE = STATUSES.filter(isCustomerCancellable);

/** Estados en los que el cliente modifica su pedido desde la app (D-159). */
export const isCustomerEditable = (status: JobStatus): boolean => STAGES[status].edit;
export const CUSTOMER_EDITABLE = STATUSES.filter(isCustomerEditable);

/** Estados en los que el cliente borra el pedido de su app (D-190). */
export const isCustomerHideable = (status: JobStatus): boolean => STAGES[status].hide;
export const CUSTOMER_HIDEABLE = STATUSES.filter(isCustomerHideable);

/** Estados en los que otro mail del cliente se junta con el pedido (D-191). */
export const MAIL_GROUPING_STATUSES: readonly JobStatus[] = STATUSES.filter((s) => STAGES[s].groupMail);

/** Estados en los que todavía se le suma un archivo al pedido (D-094). */
export const FILE_OPEN_STATUSES = STATUSES.filter((s) => STAGES[s].addFile);
export const canAddFile = (status: JobStatus): boolean => STAGES[status].addFile;

/** null: lo puede cancelar (o ya está cancelado). */
export function cancelBlock(status: JobStatus): CancelBlock | null {
  const cancel = STAGES[status].cancel;
  return cancel === "OPEN" || cancel === "CANCELLED" ? null : cancel;
}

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

/** WhatsApp y teléfono de cada sucursal, en Configuración (D-119). Es su propia configuración, no la de los avisos. */
export const BRANCH_CONTACTS_SETTING_KEY = "branch-contacts";
export const branchContactsSchema = z.object({ chile: branchContactSchema, "san-juan": branchContactSchema });
export type BranchContacts = z.infer<typeof branchContactsSchema>;
/** Números inventados hasta que el dueño cargue los reales (Ezequiel, 30/11). TODO(spec): I-32. */
export const DEFAULT_BRANCH_CONTACTS: BranchContacts = {
  chile: { whatsapp: "+5493870000001", phone: "387 000-0001" },
  "san-juan": { whatsapp: "+5493870000002", phone: "387 000-0002" },
};

/** Lee una configuración guardada (AppSetting): si falta o no es válida, vale la de fábrica. */
export function parseSetting<T>(value: unknown, schema: z.ZodType<T>, fallback: T): T {
  const parsed = schema.safeParse(value);
  return parsed.success ? parsed.data : fallback;
}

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
export function cancelBlockedFor(status: JobStatus, sectorCode: string, contacts: BranchContacts) {
  const block = cancelBlock(status);
  if (!block) return null;
  const contact = contacts[defaultPickupBranch(sectorCode)];
  return {
    text: cancelBlockedText(block, contact),
    whatsappUrl: block === "DEPOSIT" ? whatsappUrl(contact) : null,
    phone: block === "PRINTING" ? contact.phone : null,
    telUrl: block === "PRINTING" ? `tel:${contact.phone.replace(/[^\d+]/g, "")}` : null,
  };
}

const decimal = z.preprocess((v) => (typeof v === "string" ? v.replace(",", ".") : v), z.coerce.number().positive().max(100_000));

/** "Modificar este pedido" en la app (D-120). Lo que no se manda no cambia. Medidas en cm. */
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

/** Lo que de verdad cambia: una medida, unas copias o un material iguales a los que ya tiene no cuentan. */
function realChanges(job: EditableJob, edit: JobEditChanges) {
  const measure = edit.widthCm !== undefined && edit.heightCm !== undefined ? formatMeasureCm(edit.widthCm, edit.heightCm) : null;
  return {
    measure: measure !== job.measure ? measure : null,
    copies: edit.copies !== job.copies ? (edit.copies ?? null) : null,
    variant: edit.variant?.id !== job.variant?.id ? (edit.variant ?? null) : null,
  };
}

function fileChange(file: NonNullable<JobEditChanges["file"]>, replacedFiles: string[] = []): string {
  if (file.mode === "add") return `Archivo sumado: ${file.name}`;
  return `Archivo nuevo: ${file.name}${replacedFiles.length ? ` (reemplaza a ${replacedFiles.join(", ")})` : ""}`;
}

/**
 * Qué hace un cambio del cliente sobre su pedido (D-120). El pedido sigue en "Archivo recibido" (D-159:
 * solo ahí se modifica). Con archivo o medida nuevos, el control automático se hace otra vez.
 * `changes` vacío: no cambió nada.
 */
export function planJobEdit(job: EditableJob, edit: JobEditChanges) {
  const real = realChanges(job, edit);
  const changes = [
    real.measure && `Medida: ${real.measure}`,
    real.copies && `Copias: ${real.copies}`,
    real.variant && `Opción de impresión: ${real.variant.name}`,
    edit.file && fileChange(edit.file, edit.replacedFiles),
    edit.note && `Aclaración: ${edit.note}`,
  ].filter((c): c is string => typeof c === "string");
  return { measure: real.measure, recheckFile: Boolean(edit.file || real.measure), changes };
}
