import { ForbiddenException, Injectable } from "@nestjs/common";
import type { JobStatus } from "@prisma/client";
import type { AuthUser } from "../auth/decorators";
import { PrismaService } from "../prisma/prisma.service";

/**
 * Producción solo ve y mueve las órdenes de su(s) sector(es) (D-017). Dueño y atención ven todos.
 */
@Injectable()
export class SectorAccess {
  constructor(private readonly prisma: PrismaService) {}

  async allowedSectorIds(user: AuthUser): Promise<string[] | "all"> {
    if (user.roles.includes("OWNER") || user.roles.includes("ATTENTION")) return "all";
    const rows = await this.prisma.userSector.findMany({ where: { userId: user.id }, select: { sectorId: true } });
    const own = rows.map((r) => r.sectorId);
    if (!own.length) return own;
    // D-082: quien tiene un tablero ve también sus sub-servicios (Gran Formato → Látex, Ecosolvente…).
    const children = await this.prisma.sector.findMany({ where: { parentId: { in: own } }, select: { id: true } });
    return [...new Set([...own, ...children.map((c) => c.id)])];
  }

  /**
   * Pasos del tablero que ve un usuario de producción (D-124), por ejemplo en Calandrado: quien imprime
   * (de "Archivo recibido" a "Impreso") y quien calandra. null: ve todos (dueño, atención o sin elegir).
   */
  async visibleStatuses(user: AuthUser): Promise<JobStatus[] | null> {
    if (user.roles.includes("OWNER") || user.roles.includes("ATTENTION")) return null;
    const row = await this.prisma.user.findUnique({ where: { id: user.id }, select: { stages: true } });
    return row?.stages.length ? row.stages : null;
  }

  /** Abrir o mover un pedido que está en un paso que no ve, no (D-124). */
  async assertStatus(user: AuthUser, status: JobStatus) {
    const visible = await this.visibleStatuses(user);
    if (visible && !visible.includes(status)) throw new ForbiddenException("Ese pedido está en un paso de tu tablero que no ves");
  }

  async assert(user: AuthUser, sectorId: string) {
    const allowed = await this.allowedSectorIds(user);
    if (allowed !== "all" && !allowed.includes(sectorId)) {
      throw new ForbiddenException("No tenés acceso a este sector");
    }
  }
}
