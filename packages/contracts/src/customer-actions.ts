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

export const isCustomerEditable = (status: JobStatus): boolean => (CUSTOMER_EDITABLE as readonly JobStatus[]).includes(status);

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
