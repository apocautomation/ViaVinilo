import { ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { isClosedStatus } from "@viavinilo/contracts";
import { AuditService } from "../audit/audit.service";
import type { AuthUser } from "../auth/decorators";
import { PrismaService } from "../prisma/prisma.service";
import { JobsService } from "./jobs.service";
import { SectorAccess } from "./sector-access";

const ars = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", minimumFractionDigits: 2 });

/** Ajustes del taller sobre un pedido que no cambian su paso: el precio (D-161) y el envío (D-162). */
@Injectable()
export class JobAdjustmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly access: SectorAccess,
    private readonly jobs: JobsService,
  ) {}

  private async find(user: AuthUser, id: string) {
    const job = await this.prisma.jobOrder.findFirst({ where: { id, deletedAt: null } });
    if (!job) throw new NotFoundException("No encontramos esa orden");
    await this.access.assert(user, job.sectorId);
    // D-124: solo quien puede mover el pedido en el paso donde está.
    await this.access.assertStatus(user, job.status);
    if (isClosedStatus(job.status)) throw new UnprocessableEntityException("El pedido ya está cerrado");
    return job;
  }

  /**
   * D-161: corrige el precio de un pedido cotizado, por ejemplo cuando al confirmar sale más.
   * Queda en el historial y en la auditoría. No le avisa al cliente: ve el precio nuevo en la app.
   */
  async setPrice(user: AuthUser, id: string, amount: string) {
    const job = await this.find(user, id);
    const before = job.quotedAmount;
    if (before === null) throw new UnprocessableEntityException("El pedido todavía no está cotizado");
    const price = new Prisma.Decimal(amount);
    if (job.depositAmount?.gt(price)) throw new UnprocessableEntityException("El precio no puede ser menor que la seña");
    if (!price.eq(before)) {
      await this.prisma.$transaction(async (tx) => {
        // Si alguien movió el pedido o cambió el precio mientras tanto, no se pisa.
        const { count } = await tx.jobOrder.updateMany({ where: { id, status: job.status, quotedAmount: before }, data: { quotedAmount: price } });
        if (count === 0) throw new ConflictException("El pedido cambió mientras lo editabas. Volvé a intentar.");
        await tx.jobEvent.create({
          data: {
            jobId: id,
            fromStatus: job.status,
            toStatus: job.status,
            userId: user.id,
            note: `Precio corregido: ${ars.format(before.toNumber())} → ${ars.format(price.toNumber())}`,
            notifiedCustomer: true,
          },
        });
        await this.audit.log({ entity: "JobOrder", entityId: id, action: "price", userId: user.id, before: { quotedAmount: before.toString() }, after: { quotedAmount: price.toString() } }, tx);
      });
    }
    return this.jobs.detail(user, id);
  }

  /** D-162: el taller marca o desmarca el pedido para enviar. Queda auditado. */
  async setShipping(user: AuthUser, id: string, shipping: boolean) {
    const job = await this.find(user, id);
    if (job.shipping !== shipping) {
      await this.prisma.$transaction(async (tx) => {
        await tx.jobOrder.update({ where: { id }, data: { shipping } });
        await this.audit.log({ entity: "JobOrder", entityId: id, action: "shipping", userId: user.id, before: { shipping: job.shipping }, after: { shipping } }, tx);
      });
    }
    return this.jobs.detail(user, id);
  }
}
