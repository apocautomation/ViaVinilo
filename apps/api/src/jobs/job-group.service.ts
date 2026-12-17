import { BadRequestException, ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { canGroup, formatJobNumber, type GroupTarget } from "@viavinilo/contracts";
import { AuditService } from "../audit/audit.service";
import type { AuthUser } from "../auth/decorators";
import { PrismaService } from "../prisma/prisma.service";
import { mailSubject } from "../common/mail-specs";
import { groupNote, groupTargetsWhere, mergedLinks, mergedSpecs, type GroupableJob } from "./job-group";
import { SectorAccess, branchJobsWhere } from "./sector-access";

const JOB_TO_GROUP = {
  id: true,
  number: true,
  customerId: true,
  sectorId: true,
  status: true,
  source: true,
  urgent: true,
  variantId: true,
  pickupBranch: true,
  measure: true,
  requestedSpecs: true,
  sourceMessageId: true,
  externalLinks: true,
  linksFetchedAt: true,
  linksNote: true,
  files: { where: { deletedAt: null }, select: { filename: true } },
} satisfies Prisma.JobOrderSelect;

/** Un cliente con más pedidos abiertos en el mismo tablero es raro: la lista no necesita más. */
const MAX_TARGETS = 20;

/**
 * D-194: el equipo junta a mano dos pedidos por mail del mismo cliente, en vez de que se junten solos (D-191):
 * a veces un cliente manda dos mails seguidos con telas distintas y son dos trabajos.
 */
@Injectable()
export class JobGroupService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly access: SectorAccess,
  ) {}

  /**
   * Los pedidos con los que se puede juntar el que está abierto, del más viejo al más nuevo. La sucursal
   * solo ve los que ve en su tablero (D-197).
   */
  async targets(user: AuthUser, job: GroupableJob): Promise<GroupTarget[]> {
    if (!canGroup(job)) return [];
    const rows = await this.prisma.jobOrder.findMany({
      where: groupTargetsWhere(job, user),
      orderBy: { createdAt: "asc" },
      take: MAX_TARGETS,
      select: { id: true, number: true, createdAt: true, requestedSpecs: true, description: true, _count: { select: { files: { where: { deletedAt: null } } } } },
    });
    return rows.map((r) => ({
      id: r.id,
      label: formatJobNumber(r.number),
      createdAt: r.createdAt.toISOString(),
      title: mailSubject(r.requestedSpecs) ?? r.description,
      fileCount: r._count.files,
    }));
  }

  /**
   * Junta el pedido `id` con `intoId`, que es el que queda: se le pasan los archivos, los links, las medidas
   * y el texto del mail. El pedido juntado se elimina (sigue en la base con su historial, D-088); el cliente
   * deja de verlo en la app y no recibe aviso. Los dos quedan en el historial y en la auditoría.
   */
  async group(user: AuthUser, id: string, intoId: string) {
    if (id === intoId) throw new BadRequestException("Elegí otro pedido");
    // Los permisos (tablero y pasos que ve, D-124) se miran antes de la transacción; adentro se vuelven a
    // leer los dos con ese mismo tablero y paso: si alguien los movió en el medio, es un conflicto.
    const found = await this.prisma.jobOrder.findMany({ where: { id: { in: [id, intoId] }, deletedAt: null, AND: [branchJobsWhere(user)] }, select: { id: true, sectorId: true, status: true } });
    const seen = (jobId: string) => found.find((f) => f.id === jobId);
    const [mine, other] = [seen(id), seen(intoId)];
    if (!mine) throw new NotFoundException("No encontramos esa orden");
    await this.access.assert(user, mine.sectorId);
    for (const job of [mine, other]) if (job) await this.access.assertStatus(user, job.status);
    return this.prisma.$transaction(async (tx) => {
      // Se bloquean los dos, siempre en el mismo orden, y se leen adentro: si alguien los movió, no se pisa.
      await tx.$queryRaw`SELECT id FROM "JobOrder" WHERE id IN (${id}, ${intoId}) ORDER BY id FOR UPDATE`;
      const joined = await tx.jobOrder.findFirst({ where: { id, deletedAt: null, sectorId: mine.sectorId, status: mine.status, AND: [branchJobsWhere(user)] }, select: JOB_TO_GROUP });
      if (!joined) throw new ConflictException("El pedido cambió mientras tanto. Actualizá el tablero.");
      if (!canGroup(joined)) throw new UnprocessableEntityException("Solo se juntan pedidos por mail, sin urgencia y antes de cotizar.");
      const kept = other && (await tx.jobOrder.findFirst({ where: { AND: [groupTargetsWhere(joined, user), { id: intoId, status: other.status }] }, select: JOB_TO_GROUP }));
      if (!kept) throw new ConflictException("Ese pedido ya no se puede juntar con este. Actualizá el tablero.");

      await tx.jobFile.updateMany({ where: { jobId: id }, data: { jobId: intoId } });
      await tx.jobOrder.update({
        where: { id: intoId },
        data: {
          ...mergedLinks(kept, joined),
          requestedSpecs: mergedSpecs(kept.requestedSpecs, joined),
          variantId: kept.variantId ?? joined.variantId,
          pickupBranch: kept.pickupBranch ?? joined.pickupBranch,
          measure: kept.measure ?? joined.measure,
          // Con varios mails juntos, el control del archivo lo deja para el equipo (file-check del worker).
          fileCheck: Prisma.DbNull,
        },
      });
      await tx.jobOrder.update({ where: { id }, data: { deletedAt: new Date() } });

      // notifiedCustomer: el renglón no genera aviso al cliente (como al pasar de tablero, D-165).
      const silent = { userId: user.id, notifiedCustomer: true };
      await tx.jobEvent.create({ data: { ...silent, jobId: intoId, fromStatus: kept.status, toStatus: kept.status, note: groupNote(joined) } });
      await tx.jobEvent.create({ data: { ...silent, jobId: id, fromStatus: joined.status, toStatus: joined.status, note: `Se juntó con el ${formatJobNumber(kept.number)}` } });
      await this.audit.log({ entity: "JobOrder", entityId: id, action: "group", userId: user.id, before: { number: joined.number, status: joined.status }, after: { deleted: true, into: kept.number } }, tx);
      return { ok: true, id: intoId, label: formatJobNumber(kept.number) };
    });
  }
}
