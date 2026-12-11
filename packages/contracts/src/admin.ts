import { z } from "zod";
import { userRoleSchema, type UserRole } from "./auth";
import { jobStatusSchema } from "./job-status";
import { pickupBranchSchema } from "./pickup";

/**
 * Configuración del ERP (D-067): usuarios con sus roles y tableros, máquinas, motivos de error y
 * avisos de la campanita. Los roles son los de la E1 (D-017, D-133); la matriz de permisos a medida es
 * de la E3.
 */

/** Contraseña del personal: mínimo 10 caracteres. */
export const staffPasswordSchema = z.string().min(10, "La contraseña tiene que tener al menos 10 caracteres").max(200);

const rolesSchema = z.array(userRoleSchema).min(1, "Elegí al menos un rol").max(3);
const sectorIdsSchema = z.array(z.string().min(1)).max(50);

export const createUserSchema = z.object({
  name: z.string().trim().min(2, "Poné el nombre").max(80),
  email: z.string().trim().toLowerCase().email("El email no es válido"),
  roles: rolesSchema,
  /** Tableros que ve (solo importa para Producción: dueño y atención ven todos). */
  sectorIds: sectorIdsSchema.default([]),
  /** Pasos del tablero que ve (solo Producción, D-124). Vacío = todos. */
  stages: z.array(jobStatusSchema).default([]),
  /** Puede ver los totales en pesos de Inicio (D-089). El dueño los ve siempre. */
  canSeeBilling: z.boolean().default(false),
  /** Sucursal cuyos pedidos consulta (solo el rol Sucursal, D-133). */
  branch: pickupBranchSchema.nullable().default(null),
  /** D-186: la sucursal ve también los pedidos de la otra. */
  seesBothBranches: z.boolean().default(false),
  /**
   * D-114: sin contraseña, el sistema le manda un mail con un link para que la cree la persona (lo
   * recomendado: nadie más la conoce). Con contraseña, se la pasa el dueño en persona.
   */
  password: staffPasswordSchema.optional(),
});
export type CreateUserInput = z.input<typeof createUserSchema>;

export const updateUserSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().toLowerCase().email("El email no es válido"),
    roles: rolesSchema,
    sectorIds: sectorIdsSchema,
    stages: z.array(jobStatusSchema),
    branch: pickupBranchSchema.nullable(),
    seesBothBranches: z.boolean(),
    canSeeBilling: z.boolean(),
    active: z.boolean(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "No hay cambios para guardar");

export const setStaffPasswordSchema = z.object({ password: staffPasswordSchema });

/** D-114: la persona crea su contraseña con el link que le llegó por mail. */
export const staffActivateSchema = z.object({ token: z.string().min(20).max(200), password: staffPasswordSchema });

/** Qué puede hacer cada rol hoy. Es informativo: lo que manda es el control de la API. */
export const ROLE_PERMISSIONS: Record<UserRole, string[]> = {
  OWNER: [
    "Todo lo de Atención y Producción, en todos los tableros",
    "Usuarios, roles, tableros, máquinas y motivos de error",
    "Prender o apagar los avisos automáticos y el control de archivos",
    "Imprimir sin seña, eliminar pedidos y dar de baja clientes",
    "Ver los totales en pesos de Inicio y decidir quién más los ve",
  ],
  ATTENTION: [
    "Conversaciones: responder por la app o por mail, y prender el bot en un chat",
    "Clientes: altas, aprobar o rechazar, editar e invitar a la app",
    "Pedidos de todos los tableros: ver, cotizar y mover, con el precio de cada uno",
    "No ve los totales vendidos de Inicio, salvo que el dueño le dé ese permiso",
  ],
  BRANCH: [
    "Consultar los pedidos que se retiran en su sucursal, para informar al cliente",
    "Tableros y trabajos por cliente, con el estado, el precio y la fecha de retiro",
    "No mueve ni cambia pedidos, no descarga archivos y no ve conversaciones ni clientes",
  ],
  PRODUCTION: ["Ver y mover los pedidos de sus tableros", "Descargar el archivo del pedido y corregir la medida", "Asignar la máquina"],
};

export const machineSchema = z.object({
  name: z.string().trim().min(2, "Poné el nombre").max(60),
  sectorIds: sectorIdsSchema.default([]),
});
export const updateMachineSchema = z
  .object({ name: z.string().trim().min(2).max(60), sectorIds: sectorIdsSchema, active: z.boolean() })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "No hay cambios para guardar");

/** D-166: `onHold` para un motivo que no es del archivo (esperar la tela del cliente): el pedido queda en espera. */
export const errorReasonSchema = z.object({
  label: z.string().trim().min(3, "Escribí el motivo").max(80),
  onHold: z.boolean().default(false),
});
export const updateErrorReasonSchema = z
  .object({ label: z.string().trim().min(3).max(80), active: z.boolean(), onHold: z.boolean() })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "No hay cambios para guardar");

export const ALERTS_SETTING_KEY = "alerts";

/** Avisos de la campanita (D-067). Los tiempos los cambia el dueño en Configuración. */
export const alertSettingsSchema = z.object({
  /** Un chat con mensajes sin leer hace más de estos minutos se marca "sin atención". */
  unansweredMinutes: z.coerce.number().int().min(5).max(24 * 60),
  /** Un pedido en "Archivo recibido" sin cotizar hace más de estas horas. */
  unquotedHours: z.coerce.number().int().min(1).max(24 * 14),
  /** Un pedido que lleva más de estas horas en el mismo paso cuenta como demorado (SPEC E1.6). */
  delayedHours: z.coerce.number().int().min(1).max(24 * 30).default(24),
  /** Los tiempos del taller se cuentan solo dentro del horario de atención (D-073). Apagado = horas corridas. */
  businessHoursOnly: z.boolean().default(false),
  /** El cliente ve en la app sus pedidos cancelados (D-073). */
  showCancelledToCustomer: z.boolean().default(true),
  /**
   * Los avisos cuentan desde esta fecha (D-128, año-mes-día). Sirve para arrancar a usar el ERP sin el
   * atraso de lo que se atendió por fuera (mails leídos desde el 20/11). null: todo.
   */
  countSince: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Elegí una fecha").nullable().default(null),
});
export type AlertSettings = z.infer<typeof alertSettingsSchema>;
export const DEFAULT_ALERT_SETTINGS: AlertSettings = {
  unansweredMinutes: 30,
  unquotedHours: 4,
  delayedHours: 24,
  businessHoursOnly: false,
  showCancelledToCustomer: true,
  countSince: null,
};

/** El cliente vuelve a pedir un pedido cancelado, tal cual o con cambios (D-075, D-151). */
export const reorderSchema = z.object({
  /** Medida nueva, si la cambia. */
  measure: z.string().trim().max(80).optional(),
  /** Qué cambia o qué quiere aclarar. */
  note: z.string().trim().max(500).optional(),
  /** D-151: vuelve a elegir si lo quiere urgente (+30%) o normal. */
  urgent: z.boolean().optional(),
});
export type ReorderInput = z.infer<typeof reorderSchema>;
