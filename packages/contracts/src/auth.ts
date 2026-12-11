import { z } from "zod";
import { isPickupBranch, type PickupBranch } from "./pickup";

/** Roles de la E1 (D-017, D-133). Coincide con el enum `UserRole` de Prisma. */
export const USER_ROLES = ["OWNER", "PRODUCTION", "ATTENTION", "BRANCH"] as const;
export const userRoleSchema = z.enum(USER_ROLES);
export type UserRole = z.infer<typeof userRoleSchema>;

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  OWNER: "Dueño",
  PRODUCTION: "Producción",
  ATTENTION: "Atención",
  BRANCH: "Sucursal",
};

/** D-133: usuario de una sucursal, que consulta pedidos y los entrega (D-164). */
export const isBranchUser = (user: { roles: readonly UserRole[] }) => user.roles.includes("BRANCH");

/**
 * D-133: el usuario de una sucursal consulta los pedidos que se retiran ahí, para informar al cliente, y
 * los entrega (D-164). Ese rol va solo (combinado con otro vería y cambiaría más) y con la sucursal elegida.
 */
export function branchRoleError(roles: readonly UserRole[], branch: string | null | undefined): string | null {
  if (!isBranchUser({ roles })) return null;
  if (roles.length > 1) return "El rol Sucursal va solo: no se combina con otros";
  return isPickupBranch(branch) ? null : "Elegí la sucursal";
}

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("El email no es válido"),
  password: z.string().min(1, "Ingresá la contraseña"),
});
export type LoginInput = z.input<typeof loginSchema>;

/** Contraseña de la app de clientes: mínimo 8 caracteres. La carga el asesor (D-039). */
export const customerPasswordSchema = z
  .string()
  .min(8, "La contraseña de la app tiene que tener al menos 8 caracteres")
  .max(200);

/** Ingreso del cliente a la app con email **o teléfono** y contraseña (D-039, D-049). */
export const customerLoginSchema = z.object({
  user: z.string().trim().min(1, "Ingresá tu email o tu celular").max(200),
  password: z.string().min(1, "Ingresá la contraseña"),
});
export type CustomerLoginInput = z.input<typeof customerLoginSchema>;

/** El cliente pide el link para crear su contraseña (D-049). */
export const requestActivationSchema = z.object({
  email: z.string().trim().toLowerCase().email("El email no es válido"),
});

/** El cliente crea su contraseña con el link que le llegó por mail (D-049). */
export const completeActivationSchema = z.object({
  token: z.string().min(20).max(200),
  password: customerPasswordSchema,
});

/** El asesor invita a la app a uno, varios o todos los que tienen email y todavía no tienen contraseña (D-049). */
export const inviteCustomersSchema = z
  .object({
    customerIds: z.array(z.string().min(1)).max(500).optional(),
    allPending: z.boolean().optional(),
  })
  .refine((v) => (v.customerIds?.length ?? 0) > 0 || v.allPending === true, "Elegí a quién invitar");

/** El asesor pone o cambia la contraseña de la app de un cliente (D-039). */
export const setAppPasswordSchema = z.object({ password: customerPasswordSchema });

/** Contraseñas del personal: mínimo 10 caracteres. */
export const passwordSchema = z.string().min(10, "La contraseña tiene que tener al menos 10 caracteres").max(200);

/** Usuario del personal con sesión iniciada, como lo devuelve `POST /auth/login`. */
export interface SessionUser {
  id: string;
  email: string;
  name: string;
  roles: UserRole[];
  /** Sucursal del usuario con rol Sucursal (D-133); null para el resto. */
  branch: PickupBranch | null;
  /** D-186: la sucursal ve también los pedidos de la otra. */
  seesBothBranches: boolean;
}
