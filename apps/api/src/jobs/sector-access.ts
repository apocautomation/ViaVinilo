import { ForbiddenException, Injectable } from "@nestjs/common";
import type { JobStatus, Prisma } from "@prisma/client";
import { PICKUP_BRANCHES, SAN_JUAN_SECTORS, isBranchUser, type PickupBranch } from "@viavinilo/contracts";
import type { AuthUser } from "../auth/decorators";
import { PrismaService } from "../prisma/prisma.service";

/**
 * Pedidos de una sucursal: los que se retiran ahí o, sin elección, los de los servicios que se producen
 * ahí (la misma regla que `jobBranch`). Es la única regla: la usan la sucursal (D-133) e Inicio (D-134).
 */
export function pickupBranchWhere(branch: PickupBranch): Prisma.JobOrderWhereInput {
  const code = branch === "san-juan" ? { in: [...SAN_JUAN_SECTORS] } : { notIn: [...SAN_JUAN_SECTORS] };
  const unchosen = { OR: [{ pickupBranch: null }, { pickupBranch: { notIn: [...PICKUP_BRANCHES] } }] };
  return { OR: [{ pickupBranch: branch }, { AND: [unchosen, { sector: { code } }] }] };
}

/**
 * D-133: pedidos que ve un usuario de sucursal: los de su sucursal. Tableros, trabajos por cliente y el
 * detalle del pedido lo usan. Sin sucursal cargada, ninguno. Para el resto, sin filtro ({}).
 * D-186/D-187: la sucursal con permiso de ver las dos las ve en el detalle y en Trabajos por cliente; en el
 * tablero, solo si prende «Ver las dos sucursales» (`ownOnly` en false).
 */
export function branchJobsWhere(user: AuthUser, { ownOnly = false }: { ownOnly?: boolean } = {}): Prisma.JobOrderWhereInput {
  if (!isBranchUser(user) || (user.seesBothBranches && !ownOnly)) return {};
  return user.branch ? pickupBranchWhere(user.branch) : { id: { in: [] } };
}

/** El tablero de un sector: él mismo, o del que cuelga si es un sub-servicio (D-082). */
export const rootOf = (s: { id: string; parentId: string | null }) => s.parentId ?? s.id;

/** Dueño, atención y sucursal ven todos los tableros y todos sus pasos. */
const seesAllBoards = (user: AuthUser) => user.roles.some((r) => r === "OWNER" || r === "ATTENTION" || r === "BRANCH");

/**
 * Producción solo ve y mueve las órdenes de su(s) sector(es) (D-017). Dueño y atención ven todos.
 * La sucursal ve todos los tableros, pero solo los pedidos que se retiran ahí (D-133).
 */
@Injectable()
export class SectorAccess {
  constructor(private readonly prisma: PrismaService) {}

  async allowedSectorIds(user: AuthUser): Promise<string[] | "all"> {
    if (seesAllBoards(user)) return "all";
    const rows = await this.prisma.userSector.findMany({ where: { userId: user.id }, select: { sectorId: true } });
    const own = rows.map((r) => r.sectorId);
    if (!own.length) return own;
    // D-082: quien tiene un tablero ve también sus sub-servicios (Gran Formato → Látex, Ecosolvente…).
    const children = await this.prisma.sector.findMany({ where: { parentId: { in: own } }, select: { id: true } });
    return [...new Set([...own, ...children.map((c) => c.id)])];
  }

  /**
   * Pedidos que cuentan Inicio y el panel de tiempos: no borrados, de los tableros del usuario y, si se
   * eligió, de una sucursal (D-134). Todo va dentro de `AND`, así un filtro que se agregue no pisa otro.
   */
  async jobScope(user: AuthUser, branch?: PickupBranch): Promise<Prisma.JobOrderWhereInput> {
    const allowed = await this.allowedSectorIds(user);
    return { deletedAt: null, AND: [allowed === "all" ? {} : { sectorId: { in: allowed } }, branch ? pickupBranchWhere(branch) : {}] };
  }

  /**
   * Pasos del tablero que ve un usuario de producción (D-124), por ejemplo en Calandrado: quien imprime
   * (de "Archivo recibido" a "Imprimiendo") y quien calandra. null: ve todos (dueño, atención o sin elegir).
   */
  async visibleStatuses(user: AuthUser): Promise<JobStatus[] | null> {
    if (seesAllBoards(user)) return null;
    const row = await this.prisma.user.findUnique({ where: { id: user.id }, select: { stages: true } });
    return row?.stages.length ? row.stages : null;
  }

  /** Abrir o mover un pedido que está en un paso que no ve, no (D-124). */
  async assertStatus(user: AuthUser, ...statuses: JobStatus[]) {
    const visible = await this.visibleStatuses(user);
    if (visible && statuses.some((s) => !visible.includes(s))) throw new ForbiddenException("Ese pedido está en un paso de tu tablero que no ves");
  }

  async assert(user: AuthUser, sectorId: string) {
    const allowed = await this.allowedSectorIds(user);
    if (allowed !== "all" && !allowed.includes(sectorId)) {
      throw new ForbiddenException("No tenés acceso a este sector");
    }
  }
}
