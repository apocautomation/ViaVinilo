import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { formatJobNumber, isCustomerEditable, jobMeters, planJobEdit, type CustomerEditableStatus, type JobEditInput } from "@viavinilo/contracts";
import { UrgencyQuotaService } from "../common/urgency-quota.service";
import { checkUpload, storeUpload, type StoredUpload, type UploadedFileLike } from "../files/upload";
import { StorageService } from "../files/storage.service";
import { PrismaService } from "../prisma/prisma.service";
import { tellTeam } from "./tell-team";

type Specs = Record<string, unknown>;
type Tx = Prisma.TransactionClient;
type Plan = ReturnType<typeof planJobEdit>;

const specsOf = (v: Prisma.JsonValue | null): Specs => (v && typeof v === "object" && !Array.isArray(v) ? (v as Specs) : {});
const tooLate = () => new ConflictException("Este pedido ya no se puede modificar desde la app: escribinos por el chat.");

const editableSelect = {
  id: true,
  number: true,
  status: true,
  urgent: true,
  sectorId: true,
  measure: true,
  requestedSpecs: true,
  variant: { select: { id: true, name: true } },
  files: { where: { deletedAt: null }, select: { id: true, filename: true } },
} satisfies Prisma.JobOrderSelect;
type EditableJob = Prisma.JobOrderGetPayload<{ select: typeof editableSelect }> & { status: CustomerEditableStatus };

/** Lo que pidió el cliente, con la medida, las copias y la aclaración nuevas (la aclaración se suma). */
function nextSpecs(specs: Specs, input: JobEditInput, plan: Plan): Specs {
  return {
    ...specs,
    ...(plan.measure ? { measures: [{ raw: plan.measure, widthCm: input.widthCm, heightCm: input.heightCm }] } : {}),
    ...(input.copies !== undefined ? { copies: input.copies } : {}),
    ...(input.note ? { note: [specs.note, input.note].filter(Boolean).join("\n") } : {}),
  };
}

/** Los cambios del pedido en sí: estado, lo pedido, medida, material y, si hace falta, otro control del archivo. */
function jobUpdate(updatedSpecs: Specs, plan: Plan, variantId: string | null): Prisma.JobOrderUncheckedUpdateManyInput {
  return {
    status: plan.nextStatus,
    requestedSpecs: updatedSpecs as Prisma.InputJsonValue,
    ...(plan.measure ? { measure: plan.measure } : {}),
    ...(variantId ? { variantId } : {}),
    ...(plan.recheckFile ? { fileCheck: Prisma.DbNull } : {}),
  };
}

/**
 * "Modificar este pedido" en la app (D-120): medida, copias, material, archivo y aclaración, solo en
 * "Archivo recibido", "Archivo con error" y "Cotizado". Si cambia algo que cambia el precio, un pedido
 * cotizado vuelve a "Archivo recibido" con el precio anterior como referencia (como al volver a pedirlo,
 * D-075). Queda en el historial, en la auditoría y como mensaje del cliente en Conversaciones.
 */
@Injectable()
export class AppJobEditService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly urgency: UrgencyQuotaService,
  ) {}

  async edit(customerId: string, number: number, input: JobEditInput, file: UploadedFileLike | undefined) {
    const job = await this.editableJob(customerId, number);
    if (file) checkUpload(file);
    if (file && !input.fileMode) throw new BadRequestException("Elegí si el archivo reemplaza al anterior o se suma");
    const variant = await this.variantFor(job.sectorId, input.variant);
    const specs = specsOf(job.requestedSpecs);
    const stored = file ? await storeUpload(this.storage, `app/${customerId}`, file) : null;
    const replace = stored !== null && input.fileMode === "replace";
    const plan = planJobEdit(
      { status: job.status, measure: job.measure, copies: typeof specs.copies === "number" ? specs.copies : null, variant: job.variant },
      // Los archivos que tenía solo cuentan como reemplazados si el nuevo los reemplaza (lo resuelve el plan).
      { ...input, variant: variant ?? undefined, file: stored && input.fileMode ? { name: stored.name, mode: input.fileMode } : undefined, replacedFiles: job.files.map((f) => f.filename) },
    );
    if (!plan.changes.length) throw new BadRequestException("No cambiaste nada");
    const updatedSpecs = nextSpecs(specs, input, plan);
    const changesMeters = job.urgent && (plan.measure !== null || input.copies !== undefined);

    await this.prisma.$transaction(async (tx) => {
      // D-151: si el pedido es urgente y el cambio agranda los metros/copias, se valida contra el cupo en curso.
      if (changesMeters) {
        const nextMeters = jobMeters({ measure: plan.measure ?? job.measure, requestedSpecs: updatedSpecs });
        await this.urgency.assertForCustomer(tx, job.sectorId, nextMeters, { excludeJobId: job.id, checkHours: false });
      }
      // Solo si sigue en el mismo estado: si el taller lo movió mientras tanto, gana el taller.
      const { count } = await tx.jobOrder.updateMany({ where: { id: job.id, status: job.status }, data: jobUpdate(updatedSpecs, plan, variant?.id ?? null) });
      if (count === 0) throw tooLate();
      await this.saveFiles(tx, job, stored, replace);
      await this.record(tx, customerId, job, plan);
      await tellTeam(tx, {
        customerId,
        jobId: job.id,
        body: `Modifiqué el pedido ${formatJobNumber(job.number)}:\n${plan.changes.join("\n")}`,
        attachments: stored ? [{ name: stored.name, key: stored.key, size: stored.size, mime: stored.mime }] : undefined,
      });
    });
  }

  private async editableJob(customerId: string, number: number): Promise<EditableJob> {
    const job = await this.prisma.jobOrder.findFirst({ where: { number, customerId, deletedAt: null }, select: editableSelect });
    if (!job) throw new NotFoundException("No encontramos ese pedido");
    const { status } = job;
    if (!isCustomerEditable(status)) throw tooLate();
    return { ...job, status };
  }

  /** El material tiene que ser del mismo servicio y estar activo (D-095). */
  private async variantFor(sectorId: string, id: string | undefined) {
    if (!id) return null;
    const variant = await this.prisma.sectorVariant.findFirst({ where: { id, sectorId, active: true }, select: { id: true, name: true } });
    if (!variant) throw new BadRequestException("Esa opción de impresión no es de este servicio");
    return variant;
  }

  /** El archivo reemplazado no se borra: queda en el pedido dado de baja. */
  private async saveFiles(tx: Tx, job: EditableJob, stored: StoredUpload | null, replace: boolean) {
    if (replace) await tx.jobFile.updateMany({ where: { id: { in: job.files.map((f) => f.id) } }, data: { deletedAt: new Date() } });
    if (stored) {
      await tx.jobFile.create({ data: { jobId: job.id, filename: stored.name, storageKey: stored.key, sizeBytes: BigInt(stored.size), mime: stored.mime, checksum: stored.checksum } });
    }
  }

  private async record(tx: Tx, customerId: string, job: EditableJob, plan: Plan) {
    await tx.jobEvent.create({
      // Sin cambio de paso, el historial lo guarda sin mandar un aviso de estado (como en D-094).
      data: { jobId: job.id, fromStatus: job.status, toStatus: plan.nextStatus, note: `Modificado por el cliente desde la app: ${plan.changes.join(" · ")}`.slice(0, 600), notifiedCustomer: plan.nextStatus === job.status },
    });
    await tx.auditLog.create({
      data: { entity: "JobOrder", entityId: job.id, action: "customer_edit", before: { status: job.status, measure: job.measure, variantId: job.variant?.id ?? null }, after: { status: plan.nextStatus, changes: plan.changes, customerId } },
    });
  }
}
