import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnprocessableEntityException,
} from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import {
  fitsUrgencyQuota,
  formatMeters,
  jobMeters,
  parseUrgencyQuotaSetting,
  quotaLeft,
  roundMeters,
  URGENCY_FREE_STATUSES,
  URGENCY_FULL_MESSAGE,
  URGENCY_QUOTA_KEY,
  urgencyAvailability,
  type UrgencyAvailability,
  type UrgencyQuotaSetting,
} from "@viavinilo/contracts";
import { PrismaService } from "../prisma/prisma.service";

/** Lock transaccional compartido entre API y worker para serializar reservas del cupo de urgencia. */
const URGENCY_LOCK_ID = 151_001;

type Db = PrismaService | Prisma.TransactionClient;

/**
 * Cupo global de urgencia en metros en curso (D-151).
 * Un pedido ocupa cupo mientras urgent=true, deletedAt=null y no pasó a READY, DELIVERED ni CANCELLED.
 */
@Injectable()
export class UrgencyQuotaService {
  constructor(private readonly prisma: PrismaService) {}

  async readSetting(db: Db = this.prisma): Promise<UrgencyQuotaSetting> {
    const row = await db.appSetting.findUnique({ where: { key: URGENCY_QUOTA_KEY } });
    return parseUrgencyQuotaSetting(row?.value);
  }

  async usedMeters(db: Db = this.prisma, excludeJobId?: string): Promise<number> {
    const rows = await db.jobOrder.findMany({
      where: {
        urgent: true,
        deletedAt: null,
        status: { notIn: [...URGENCY_FREE_STATUSES] },
        ...(excludeJobId ? { id: { not: excludeJobId } } : {}),
      },
      select: { measure: true, requestedSpecs: true },
    });
    const total = rows.reduce((sum, row) => sum + (jobMeters(row) ?? 0), 0);
    return roundMeters(total);
  }

  async snapshot(
    now = new Date(),
    db: Db = this.prisma,
  ): Promise<{ setting: UrgencyQuotaSetting; availability: UrgencyAvailability }> {
    const [setting, used] = await Promise.all([this.readSetting(db), this.usedMeters(db)]);
    return { setting, availability: urgencyAvailability(setting, used, now) };
  }

  private async lock(tx: Prisma.TransactionClient): Promise<void> {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${URGENCY_LOCK_ID})`;
  }

  private assertValidMeters(requestedMeters: number | null): number {
    if (requestedMeters === null || requestedMeters <= 0) {
      throw new BadRequestException("Cargá las medidas del pedido para pedir el servicio de urgencia.");
    }
    return requestedMeters;
  }

  /**
   * Valida cupo (y opcionalmente ventana horaria) dentro de una transacción para pedidos de clientes.
   * Lanza 409 si está desactivado, fuera de horario o sin metros suficientes.
   */
  async assertForCustomer(
    tx: Prisma.TransactionClient,
    requestedMeters: number | null,
    opts: { excludeJobId?: string; checkHours?: boolean; now?: Date } = {},
  ): Promise<void> {
    await this.lock(tx);
    const [setting, used] = await Promise.all([this.readSetting(tx), this.usedMeters(tx, opts.excludeJobId)]);
    const avail = urgencyAvailability(setting, used, opts.now ?? new Date());
    const closedOrOff = setting.maxMeters <= 0 || ((opts.checkHours ?? true) && avail.reason === "closed");
    if (closedOrOff) throw new ConflictException(avail.message ?? URGENCY_FULL_MESSAGE);

    const meters = this.assertValidMeters(requestedMeters);
    const left = quotaLeft(setting, used);
    if (!fitsUrgencyQuota({ available: left > 0, leftMeters: left }, meters)) {
      throw new ConflictException(URGENCY_FULL_MESSAGE);
    }
  }

  /**
   * Valida cupo de metros para el equipo en el ERP (D-151): respeta el cupo en metros pero no la
   * ventana horaria de clientes.
   */
  async assertForStaff(
    tx: Prisma.TransactionClient,
    requestedMeters: number | null,
    opts: { excludeJobId?: string } = {},
  ): Promise<void> {
    await this.lock(tx);
    if (requestedMeters === null || requestedMeters <= 0) {
      throw new UnprocessableEntityException("Cargá la medida del pedido antes de marcarlo como urgente");
    }
    const [setting, used] = await Promise.all([this.readSetting(tx), this.usedMeters(tx, opts.excludeJobId)]);
    if (setting.maxMeters <= 0) {
      throw new ConflictException(
        "El cupo de urgencia está en 0. Para marcar pedidos urgentes, configurá un cupo en Configuración → Tableros y máquinas.",
      );
    }
    const left = quotaLeft(setting, used);
    if (!fitsUrgencyQuota({ available: left > 0, leftMeters: left }, requestedMeters)) {
      throw new ConflictException(
        `No alcanza el cupo de urgencia (${formatMeters(used)} de ${formatMeters(setting.maxMeters)} m en curso; este pedido suma ${formatMeters(requestedMeters)} m). Para habilitarlo, ampliá el cupo en Configuración → Tableros y máquinas.`,
      );
    }
  }
}
