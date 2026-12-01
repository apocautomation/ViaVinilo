import { createParamDecorator, ExecutionContext, SetMetadata } from "@nestjs/common";
import { isPickupBranch, type PickupBranch, type UserRole } from "@viavinilo/contracts";

export const IS_PUBLIC = "isPublic";
export const ROLES = "roles";

/** Ruta sin login (por ejemplo /health y /auth/login). */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Roles que pueden usar la ruta. OWNER siempre puede (D-017). */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES, roles);

export const BRANCH_READ = "branchRead";

/**
 * D-133: el usuario de sucursal solo consulta. Entra únicamente a las rutas marcadas con esto (ver
 * pedidos, tableros y trabajos por cliente); todo lo demás le da 403, también lo que se agregue después.
 */
export const BranchCanRead = () => SetMetadata(BRANCH_READ, true);

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  roles: UserRole[];
  /** Sucursal del rol Sucursal (D-133). Null para el resto. */
  branch: PickupBranch | null;
}

/** El usuario de la base como lo ven los controladores. */
export function toAuthUser(user: { id: string; email: string; name: string; roles: UserRole[]; branch: string | null }): AuthUser {
  return { id: user.id, email: user.email, name: user.name, roles: user.roles, branch: isPickupBranch(user.branch) ? user.branch : null };
}

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => {
  return ctx.switchToHttp().getRequest().user;
});

/** Ruta de la app de clientes: exige la sesión de un cliente activo, no la del personal (D-038). */
export const IS_CUSTOMER_ROUTE = "isCustomerRoute";
export const CustomerAuth = () => SetMetadata(IS_CUSTOMER_ROUTE, true);

/** Tipo de sesión que va en el token. Los tokens del personal no llevan `kind`. */
export const CUSTOMER_TOKEN_KIND = "customer";

export interface AuthCustomer {
  id: string;
  customerNumber: number;
}

export const CurrentCustomer = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthCustomer => {
  return ctx.switchToHttp().getRequest().customer;
});
