import { z } from "zod";
import { customerPasswordSchema } from "./auth";
import { normalizeDni, normalizeEmail, normalizePhone } from "./contact";

export const CUSTOMER_STATUSES = ["PENDING", "ACTIVE", "BLOCKED"] as const;
export const customerStatusSchema = z.enum(CUSTOMER_STATUSES);
export type CustomerStatus = z.infer<typeof customerStatusSchema>;

export const CUSTOMER_STATUS_LABELS: Record<CustomerStatus, string> = {
  PENDING: "Alta pendiente",
  ACTIVE: "Activo",
  BLOCKED: "Bloqueado",
};

export const emailSchema = z
  .string()
  .trim()
  .email("El email no es válido")
  .transform(normalizeEmail);

export const phoneSchema = z.string().transform((value, ctx) => {
  const phone = normalizePhone(value);
  if (!phone) {
    ctx.addIssue({ code: "custom", message: "El teléfono no es válido" });
    return z.NEVER;
  }
  return phone;
});

/** DNI argentino: 7 u 8 dígitos. Se aceptan puntos y espacios al cargarlo. */
export const dniSchema = z
  .string()
  .transform(normalizeDni)
  .refine((d) => /^\d{7,8}$/.test(d), "El DNI tiene que tener 7 u 8 números");

const nameSchema = z.string().trim().min(1, "No puede estar vacío").max(80);

/** Condición frente al IVA (D-038). Coincide con el enum `TaxCondition` de Prisma. */
export const TAX_CONDITIONS = ["RESPONSABLE_INSCRIPTO", "MONOTRIBUTO", "EXENTO", "CONSUMIDOR_FINAL"] as const;
export const taxConditionSchema = z.enum(TAX_CONDITIONS);
export type TaxCondition = z.infer<typeof taxConditionSchema>;

export const TAX_CONDITION_LABELS: Record<TaxCondition, string> = {
  RESPONSABLE_INSCRIPTO: "Responsable inscripto",
  MONOTRIBUTO: "Monotributo",
  EXENTO: "Exento",
  CONSUMIDOR_FINAL: "Consumidor final",
};

/** CUIT/CUIL: 11 dígitos con dígito verificador válido. Se aceptan guiones y espacios al cargarlo. */
export function normalizeCuit(cuit: string): string {
  return cuit.replace(/\D/g, "");
}

export function isValidCuit(cuit: string): boolean {
  const d = normalizeCuit(cuit);
  if (!/^\d{11}$/.test(d)) return false;
  const weights = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  const sum = weights.reduce((acc, w, i) => acc + w * Number(d[i]), 0);
  const mod = 11 - (sum % 11);
  const check = mod === 11 ? 0 : mod === 10 ? 9 : mod;
  return check === Number(d[10]);
}

export const cuitSchema = z
  .string()
  .transform(normalizeCuit)
  .refine(isValidCuit, "El CUIT no es válido: revisá los 11 números");

/** Avisos al cliente (D-038). Sin valor guardado = los dos prendidos. */
export const notificationPrefsSchema = z.object({ push: z.boolean(), email: z.boolean() });
export type NotificationPrefs = z.infer<typeof notificationPrefsSchema>;
export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = { push: true, email: true };

const optionalText = (max: number) => z.string().trim().max(max).transform((v) => v || undefined).optional();

/**
 * Datos de la ficha que no son la identidad ni los contactos (D-038). Los fiscales son para
 * facturar con ARCA en la E3 y son opcionales hasta entonces.
 */
const profileFields = {
  businessName: optionalText(120),
  cuit: z.union([z.literal("").transform(() => undefined), cuitSchema]).optional(),
  legalName: optionalText(160),
  taxCondition: taxConditionSchema.optional(),
  fiscalAddress: optionalText(200),
  city: optionalText(80),
  province: optionalText(80),
  creditEnabled: z.boolean().optional(),
  notificationPrefs: notificationPrefsSchema.optional(),
};

/** Alta de cliente desde el ERP (D-038). Datos mínimos de la actualización §2.1 más la ficha. */
export const createCustomerSchema = z.object({
  firstName: nameSchema,
  lastName: nameSchema,
  dni: dniSchema,
  emails: z.array(emailSchema).min(1, "Cargá al menos un email"),
  phones: z.array(phoneSchema).min(1, "Cargá al menos un teléfono"),
  internalNotes: z.string().trim().max(2000).optional(),
  isTrade: z.boolean().optional(),
  ...profileFields,
  /** Contraseña de la app (D-039). Opcional: sin ella el cliente no puede entrar hasta que se la carguen. */
  appPassword: z.union([z.literal("").transform(() => undefined), customerPasswordSchema]).optional(),
});
export type CreateCustomerInput = z.input<typeof createCustomerSchema>;

/** En la edición, null borra el dato. */
const nullableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((v) => v || null);

export const updateCustomerSchema = z
  .object({
    firstName: nameSchema,
    lastName: nameSchema,
    dni: dniSchema,
    internalNotes: z.string().trim().max(2000).nullable(),
    isTrade: z.boolean(),
    businessName: nullableText(120),
    cuit: z.union([z.literal("").transform(() => null), z.null(), cuitSchema]),
    legalName: nullableText(160),
    taxCondition: taxConditionSchema.nullable(),
    fiscalAddress: nullableText(200),
    city: nullableText(80),
    province: nullableText(80),
    creditEnabled: z.boolean(),
    notificationPrefs: notificationPrefsSchema,
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "No hay cambios para guardar");
export type UpdateCustomerInput = z.input<typeof updateCustomerSchema>;

export const addEmailSchema = z.object({ email: emailSchema, isPrimary: z.boolean().optional() });
export const addPhoneSchema = z.object({ phone: phoneSchema, isPrimary: z.boolean().optional() });

/** Filtros de "datos a completar" (D-049). */
export const CUSTOMER_GAPS = ["NO_EMAIL", "NO_DNI", "NO_APP_PASSWORD"] as const;
export const customerGapSchema = z.enum(CUSTOMER_GAPS);
export type CustomerGap = z.infer<typeof customerGapSchema>;

export const listCustomersSchema = z.object({
  search: z.string().trim().max(100).optional(),
  /** D-203: el N.º exacto. `search` también mira teléfonos y DNI: un N.º corto trae a media lista. */
  number: z.coerce.number().int().min(1).max(999_999_999).optional(),
  status: customerStatusSchema.optional(),
  gap: customerGapSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
export type ListCustomersQuery = z.input<typeof listCustomersSchema>;

export const blockCustomerSchema = z.object({
  reason: z.string().trim().min(1, "Indicá el motivo").max(500),
});

/**
 * Datos mínimos para que un asesor apruebe el alta (actualización §2.1): nombre, apellido, DNI,
 * al menos un email y al menos un teléfono. Devuelve los campos que faltan (vacío = se puede aprobar).
 */
export function missingFieldsForApproval(c: {
  firstName: string | null;
  lastName: string | null;
  dni: string | null;
  /** D-137: el alta pedida desde la app trae el CUIT de la empresa en vez del DNI. */
  cuit: string | null;
  emailCount: number;
  phoneCount: number;
}): string[] {
  const missing: string[] = [];
  if (!c.firstName) missing.push("nombre");
  if (!c.lastName) missing.push("apellido");
  if (!c.dni && !c.cuit) missing.push("DNI o CUIT");
  if (c.emailCount < 1) missing.push("email");
  if (c.phoneCount < 1) missing.push("teléfono");
  return missing;
}

/** Cliente como lo devuelve la API (`GET /customers/:id`). */
export interface CustomerDetail {
  id: string;
  customerNumber: number;
  firstName: string | null;
  lastName: string | null;
  dni: string | null;
  status: CustomerStatus;
  internalNotes: string | null;
  isTrade: boolean;
  businessName: string | null;
  cuit: string | null;
  legalName: string | null;
  taxCondition: TaxCondition | null;
  fiscalAddress: string | null;
  city: string | null;
  province: string | null;
  creditEnabled: boolean;
  notificationPrefs: NotificationPrefs | null;
  emails: { id: string; email: string; isPrimary: boolean }[];
  phones: { id: string; phone: string; isPrimary: boolean }[];
  /** Cuándo se cargó la contraseña de la app. Null = no puede entrar (D-039). */
  appPasswordSetAt: string | null;
  /** Última invitación a la app (D-049). */
  appInvitedAt: string | null;
  importSource: string | null;
  createdAt: string;
}

/** Una página del listado de clientes (`GET /customers`). */
export interface CustomerListPage {
  total: number;
  page: number;
  pageSize: number;
  items: CustomerDetail[];
}

/**
 * D-137: el cliente pide el alta desde la app con sus datos. Queda pendiente hasta que un asesor la
 * aprueba; al aprobarla le llega por mail una clave temporal.
 */
export const signupRequestSchema = z.object({
  firstName: nameSchema,
  lastName: nameSchema,
  businessName: z.string().trim().min(2, "Poné el nombre de tu empresa").max(120),
  cuit: cuitSchema,
  phone: phoneSchema,
  email: emailSchema,
});
export type SignupRequest = z.output<typeof signupRequestSchema>;
/** Lo que escribe el cliente en el formulario, antes de normalizarlo. */
export type SignupForm = Record<keyof z.input<typeof signupRequestSchema>, string>;

/**
 * D-167: el taller no sabía quién era "Taller Norte" ni de qué marca era "Ana Paz". Para enviar un
 * trabajo desde la app el cliente tiene que dar su nombre y su empresa o marca, o decir que no tiene.
 * Se guarda en su ficha: la próxima vez ya está.
 */
export const senderIdentitySchema = z
  .object({
    firstName: nameSchema,
    lastName: nameSchema,
    // D-183: null es lo que deja el transform con «No tengo»; la app manda eso y la API lo vuelve a validar.
    businessName: z.string().trim().max(120).nullable(),
    noBusinessName: z.boolean(),
  })
  .refine((v) => v.noBusinessName || (v.businessName ?? "").length >= 2, {
    message: "Poné tu empresa o marca, o marcá que no tenés",
    path: ["businessName"],
  })
  .transform((v) => ({ ...v, businessName: v.noBusinessName ? null : v.businessName }));
export type SenderIdentity = z.output<typeof senderIdentitySchema>;

/** D-167: hay que pedirle los datos antes de enviar: le falta el nombre o no dijo nada de la marca. */
export const needsSenderIdentity = (c: {
  firstName: string | null;
  lastName: string | null;
  businessName: string | null;
  noBusinessName: boolean;
}): boolean => !c.firstName?.trim() || !c.lastName?.trim() || (!c.businessName && !c.noBusinessName);

/**
 * D-195: por qué el sistema cree que un alta pendiente es un cliente que ya existe. Casi todos los
 * clientes importados no tienen mail: cuando escriben desde uno, el mail arma un alta nueva.
 */
export const MATCH_REASONS = [
  "DNI",
  "PHONE",
  "DOMAIN",
  "NAME",
  "COMPANY",
  "NUMBER",
  "SIMILAR_NAME",
  "NAME_IN_MAIL",
] as const;
export type MatchReason = (typeof MATCH_REASONS)[number];

export const MATCH_REASON_LABELS: Record<MatchReason, string> = {
  DNI: "mismo DNI o CUIT",
  PHONE: "mismo teléfono",
  DOMAIN: "mail de la misma empresa",
  NAME: "mismo nombre",
  COMPANY: "nombra su empresa",
  NUMBER: "dijo ser ese N.º de cliente",
  SIMILAR_NAME: "nombre parecido",
  NAME_IN_MAIL: "su nombre está en el mail",
};

/**
 * D-054: la nota del alta cuando el mail dice "soy el cliente N.º …". La escribe el worker y la lee la búsqueda
 * del cliente real (D-195): por eso el texto vive acá.
 */
export const claimedNumberNote = (n: number | string) => `Dice ser el cliente N.º ${n}`;
export const claimedNumbers = (notes: string): number[] =>
  [...notes.matchAll(/Dice ser el cliente N\.º (\d+)/g)].map(([, n]) => Number(n));

/** Cliente que puede ser el mismo que el alta pendiente. `sure`: hay un dato que casi no se repite (DNI, teléfono…). */
export interface CustomerMatch {
  id: string;
  customerNumber: number;
  firstName: string | null;
  lastName: string | null;
  businessName: string | null;
  status: CustomerStatus;
  reasons: MatchReason[];
  sure: boolean;
}

/** D-195: un alta pendiente y el cliente que más se le parece (lista para unir fichas). */
export interface PendingMatch {
  pending: {
    id: string;
    customerNumber: number;
    firstName: string | null;
    lastName: string | null;
    email: string | null;
    openJobs: number;
  };
  match: CustomerMatch;
}

export const mergeCustomerSchema = z.object({ into: z.string().min(1) });
export type MergeCustomerInput = z.infer<typeof mergeCustomerSchema>;

/** Lo que devuelve unir: la ficha que quedó y lo que se le pasó. */
export interface MergeResult {
  id: string;
  customerNumber: number;
  jobs: number;
  emails: string[];
}
