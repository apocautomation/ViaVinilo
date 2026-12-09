import { BadRequestException, ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from "@nestjs/common";
import { Prisma, type JobStatus } from "@prisma/client";
import { canChangeBoard, isBeforeQuote } from "@viavinilo/contracts";
import { AuditService } from "../audit/audit.service";
import type { AuthUser } from "../auth/decorators";
import { PrismaService } from "../prisma/prisma.service";
import { JobsService, actorOf } from "./jobs.service";
import { SectorAccess, rootOf } from "./sector-access";

type JobToMove = Prisma.JobOrderGetPayload<{ include: { sector: true; variant: { select: { code: true } } } }>;
type SectorToMove = Prisma.SectorGetPayload<{ include: { stages: true; machines: true } }>;

/** Pasos que no son de la secuencia de un tablero: el pedido puede estar ahí en cualquiera. */
const OFF_SEQUENCE: readonly JobStatus[] = ["PENDING_SIGNUP", "FILE_ERROR", "CANCELLED"];

/** Pasar un pedido a otro sub-servicio de su tablero (D-082) o a otro tablero (D-165). */
@Injectable()
export class JobSectorMoveService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly access: SectorAccess,
    private readonly jobs: JobsService,
  ) {}

  /**
   * Cambia el sub-servicio de un pedido (D-082): por ejemplo, un mail que entró a la casilla general de
   * Gran Formato y era de Látex. Solo dentro del mismo tablero; queda auditado.
   */
  async moveService(user: AuthUser, id: string, code: string) {
    const job = await this.find(user, id);
    const target = await this.activeSector(code);
    if (!target || rootOf(target) !== rootOf(job.sector)) throw new BadRequestException("Ese servicio no es de este tablero");
    await this.access.assert(user, target.id);
    if (target.id !== job.sectorId) await this.changeSector(user, job, target, "service");
    return this.jobs.detail(user, id);
  }

  /**
   * D-165: el cliente mandó el archivo al mail de otro tablero (DTF Textil y DTF UV se confunden). Quien
   * lo recibe lo pasa al tablero que va, aunque no sea suyo, antes de cotizar: el precio y la máquina son
   * de cada tablero. Un archivo con error vuelve a "Archivo recibido": se controla con las reglas del
   * tablero nuevo. Queda en el historial (sin avisarle al cliente) y en la auditoría.
   */
  async moveBoard(user: AuthUser, id: string, code: string) {
    const job = await this.find(user, id);
    await this.access.assertStatus(user, job.status);
    if (!canChangeBoard(job.status, actorOf(user))) {
      throw new UnprocessableEntityException("Solo se pasa a otro tablero antes de cotizar. Volvelo a «Archivo recibido» primero.");
    }
    const target = await this.activeSector(code);
    if (!target || target.parentId || target.id === rootOf(job.sector)) throw new BadRequestException("Elegí otro tablero");
    await this.changeSector(user, job, target, "board");
    // El pedido ya es de otro tablero, que quien lo pasó puede no ver: no se devuelve el detalle.
    return { ok: true, sector: { code: target.code, name: target.name } };
  }

  private async find(user: AuthUser, id: string) {
    const job = await this.prisma.jobOrder.findFirst({ where: { id, deletedAt: null }, include: { sector: true, variant: { select: { code: true } } } });
    if (!job) throw new NotFoundException("No encontramos esa orden");
    await this.access.assert(user, job.sectorId);
    return job;
  }

  private activeSector(code: string) {
    return this.prisma.sector.findFirst({ where: { code, active: true }, include: { stages: true, machines: true } });
  }

  private async changeSector(user: AuthUser, job: JobToMove, target: SectorToMove, kind: "service" | "board") {
    // En el otro tablero el pedido arranca de nuevo: nadie descargó ni preparó el archivo ahí (D-168).
    const status: JobStatus = kind === "board" && (job.status === "FILE_ERROR" || isBeforeQuote(job.status)) ? "RECEIVED" : job.status;
    if (!OFF_SEQUENCE.includes(status) && !target.stages.some((s) => s.status === status)) {
      throw new UnprocessableEntityException("Ese servicio no tiene el paso en el que está el pedido");
    }
    // La máquina se conserva solo si también trabaja en el servicio nuevo; la opción, si el servicio nuevo
    // tiene la misma (D-117: el mismo vinilo está en Látex y en Ecosolvente).
    const keepsMachine = !job.machineId || target.machines.some((m) => m.machineId === job.machineId);
    const variant = job.variant ? await this.prisma.sectorVariant.findFirst({ where: { sectorId: target.id, code: job.variant.code, active: true }, select: { id: true } }) : null;
    try {
      await this.prisma.$transaction(async (tx) => {
        // Si alguien lo movió de paso en el medio (por ejemplo, lo cotizó), no se pisa.
        // fileCheck en null: el mínimo de resolución puede ser otro, se vuelve a controlar.
        const { count } = await tx.jobOrder.updateMany({
          where: { id: job.id, status: job.status },
          data: { status, sectorId: target.id, ...(keepsMachine ? {} : { machineId: null }), variantId: variant?.id ?? null, ...(status === "RECEIVED" ? { fileCheck: Prisma.DbNull } : {}) },
        });
        if (count === 0) throw new ConflictException("La orden cambió mientras tanto. Actualizá el tablero.");
        if (kind === "board") {
          await tx.jobEvent.create({
            data: { jobId: job.id, fromStatus: job.status, toStatus: status, userId: user.id, note: `No iba en ${job.sector.name}: pasado a ${target.name}`, notifiedCustomer: true },
          });
        }
        await this.audit.log({ entity: "JobOrder", entityId: job.id, action: kind, userId: user.id, before: { sector: job.sector.code }, after: { sector: target.code } }, tx);
      });
    } catch (e) {
      // El cliente mandó el mismo mail a las dos casillas: el otro tablero ya tiene ese pedido.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        throw new ConflictException(`Ese mail ya tiene un pedido en ${target.name}: eliminá este.`);
      }
      throw e;
    }
  }
}
