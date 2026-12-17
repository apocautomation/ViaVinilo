import { BadRequestException, ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { canGroup, formatJobNumber, type GroupTarget } from "@viavinilo/contracts";
import { AuditService } from "../audit/audit.service";
import type { AuthUser } from "../auth/decorators";
import { PrismaService } from "../prisma/prisma.service";
import { mailSubject } from "../common/mail-specs";
import { MAX_GROUP_TARGETS, groupNote, groupTargetsWhere, mergedLinks, mergedSpecs, type GroupableJob } from "./job-group";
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

type JobToGroup = Prisma.JobOrderGetPayload<{ select: typeof JOB_TO_GROUP }>;

/** Del más viejo al más nuevo; dos mails del mismo instante, por número. */
const OLDEST_FIRST: Prisma.JobOrderOrderByWithRelationInput[] = [{ createdAt: "asc" }, { number: "asc" }];

/** Juntar 20 pedidos son unas 160 consultas en una transacción: más que los 5 s que da Prisma por defecto. */
const GROUP_TIMEOUT_MS = 20_000;

/**
 * D-194: el equipo junta a mano pedidos por mail del mismo cliente, en vez de que se junten solos (D-191):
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
      orderBy: OLDEST_FIRST,
      take: MAX_GROUP_TARGETS,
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
   * Junta en el pedido `id`, que es el que queda, los pedidos `from` (D-198: uno o varios): se le pasan los
   * archivos, los links, las medidas y el texto de cada mail, debajo del suyo y del más viejo al más nuevo. Los juntados se
   * eliminan (siguen en la base con su historial, D-088); el cliente deja de verlos en la app y no recibe
   * aviso. Todos quedan en el historial y en la auditoría. Se juntan todos o ninguno.
   */
  async group(user: AuthUser, id: string, from: string[]) {
    const ids = [...new Set(from)];
    if (ids.includes(id)) throw new BadRequestException("Elegí otros pedidos");
    // Los permisos (tablero y pasos que ve, D-124) se miran antes de la transacción; adentro se vuelven a
    // leer todos con ese mismo tablero y paso: si alguien los movió en el medio, es un conflicto.
    const found = await this.prisma.jobOrder.findMany({ where: { id: { in: [id, ...ids] }, deletedAt: null, AND: [branchJobsWhere(user)] }, select: { id: true, sectorId: true, status: true } });
    const mine = found.find((f) => f.id === id);
    if (!mine) throw new NotFoundException("No encontramos esa orden");
    await this.access.assert(user, mine.sectorId);
    await this.access.assertStatus(user, ...found.map((f) => f.status));
    const seenStatus = new Map(found.map((f) => [f.id, f.status]));
    return this.prisma.$transaction(async (tx) => {
      // Se bloquean todos, siempre en el mismo orden, y se leen adentro: si alguien los movió, no se pisa.
      await tx.$queryRaw`SELECT id FROM "JobOrder" WHERE id IN (${Prisma.join([id, ...ids])}) ORDER BY id FOR UPDATE`;
      let kept = await tx.jobOrder.findFirst({ where: { id, deletedAt: null, sectorId: mine.sectorId, status: mine.status, AND: [branchJobsWhere(user)] }, select: JOB_TO_GROUP });
      if (!kept) throw new ConflictException("El pedido cambió mientras tanto. Actualizá el tablero.");
      if (!canGroup(kept)) throw new UnprocessableEntityException("Solo se juntan pedidos por mail, sin urgencia y antes de cotizar.");
      const absorbed = await tx.jobOrder.findMany({ where: { AND: [groupTargetsWhere(kept, user), { id: { in: ids } }] }, orderBy: OLDEST_FIRST, select: JOB_TO_GROUP });
      if (absorbed.length !== ids.length || absorbed.some((j) => j.status !== seenStatus.get(j.id)))
        throw new ConflictException("Alguno de esos pedidos ya no se puede juntar con este. Actualizá el tablero.");
      for (const job of absorbed) kept = await this.absorb(tx, user, kept, job);
      return { ok: true, id, label: formatJobNumber(kept.number), joined: absorbed.length };
    }, { timeout: GROUP_TIMEOUT_MS });
  }

  /** Pasa `joined` a `kept` y elimina `joined`. Devuelve `kept` como quedó, para sumarle el siguiente. */
  private async absorb(tx: Prisma.TransactionClient, user: AuthUser, kept: JobToGroup, joined: JobToGroup) {
    await tx.jobFile.updateMany({ where: { jobId: joined.id }, data: { jobId: kept.id } });
    const updated = await tx.jobOrder.update({
      where: { id: kept.id },
      data: {
        ...mergedLinks(kept, joined),
        requestedSpecs: mergedSpecs(kept.requestedSpecs, joined),
        variantId: kept.variantId ?? joined.variantId,
        pickupBranch: kept.pickupBranch ?? joined.pickupBranch,
        measure: kept.measure ?? joined.measure,
        // Con varios mails juntos, el control del archivo lo deja para el equipo (file-check del worker).
        fileCheck: Prisma.DbNull,
      },
      select: JOB_TO_GROUP,
    });
    await tx.jobOrder.update({ where: { id: joined.id }, data: { deletedAt: new Date() } });

    // notifiedCustomer: el renglón no genera aviso al cliente (como al pasar de tablero, D-165).
    const silent = { userId: user.id, notifiedCustomer: true };
    await tx.jobEvent.create({ data: { ...silent, jobId: kept.id, fromStatus: kept.status, toStatus: kept.status, note: groupNote(joined) } });
    await tx.jobEvent.create({ data: { ...silent, jobId: joined.id, fromStatus: joined.status, toStatus: joined.status, note: `Se juntó con el ${formatJobNumber(kept.number)}` } });
    await this.audit.log({ entity: "JobOrder", entityId: joined.id, action: "group", userId: user.id, before: { number: joined.number, status: joined.status }, after: { deleted: true, into: kept.number } }, tx);
    return updated;
  }
}
