import { createParamDecorator, ExecutionContext, SetMetadata } from "@nestjs/common";
import { isPickupBranch, type PickupBranch, type UserRole } from "@viavinilo/contracts";

export const IS_PUBLIC = "isPublic";
export const ROLES = "roles";

/** Ruta sin login (por ejemplo /health y /auth/login). */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Roles que pueden usar la ruta. OWNER siempre puede (D-017). */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES, roles);

export const BRANCH_ROUTE = "branchRoute";

/**
 * D-133: el usuario de sucursal entra únicamente a las rutas marcadas con esto; todo lo demás le da 403,
 * también lo que se agregue después. Para consultar: pedidos, tableros y trabajos por cliente.
 */
export const BranchCanRead = () => SetMetadata(BRANCH_ROUTE, "read");

/** D-164: rutas con las que la sucursal mueve pedidos (el paso lo decide `jobActions`) o los junta (D-197). */
export const BranchCanDeliver = () => SetMetadata(BRANCH_ROUTE, "deliver");

/** D-203: rutas con las que la sucursal edita clientes, sus mails y teléfonos, y une fichas repetidas. */
export const BranchCanEditCustomers = () => SetMetadata(BRANCH_ROUTE, "customers");

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  roles: UserRole[];
  /** Sucursal del rol Sucursal (D-133). Null para el resto. */
  branch: PickupBranch | null;
  /** D-186: la sucursal ve también los pedidos de la otra. */
  seesBothBranches: boolean;
}

/** El usuario de la base como lo ven los controladores. */
export function toAuthUser(user: { id: string; email: string; name: string; roles: UserRole[]; branch: string | null; seesBothBranches: boolean }): AuthUser {
  return { id: user.id, email: user.email, name: user.name, roles: user.roles, branch: isPickupBranch(user.branch) ? user.branch : null, seesBothBranches: user.seesBothBranches };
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
