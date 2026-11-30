import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { formatJobNumber, isCustomerEditable, planJobEdit, type JobEditInput } from "@viavinilo/contracts";
import { checkUpload, storeUpload, type UploadedFileLike } from "../files/upload";
import { StorageService } from "../files/storage.service";
import { PrismaService } from "../prisma/prisma.service";

const PREVIEW_CHARS = 140;
type Specs = Record<string, unknown>;
const specsOf = (v: Prisma.JsonValue | null): Specs => (v && typeof v === "object" && !Array.isArray(v) ? (v as Specs) : {});

/**
 * "Modificar este pedido" en la app (D-119): medida, copias, material, archivo y aclaración, solo en
 * "Archivo recibido", "Archivo con error" y "Cotizado". Si cambia algo que cambia el precio, un pedido
 * cotizado vuelve a "Archivo recibido" con el precio anterior como referencia (como al volver a pedirlo,
 * D-075). Queda en el historial, en la auditoría y como mensaje del cliente en Conversaciones.
 */
@Injectable()
export class AppJobEditService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async edit(customerId: string, number: number, input: JobEditInput, file: UploadedFileLike | undefined) {
    const job = await this.prisma.jobOrder.findFirst({
      where: { number, customerId, deletedAt: null },
      select: { id: true, number: true, status: true, sectorId: true, measure: true, requestedSpecs: true, variant: { select: { id: true, name: true } }, files: { where: { deletedAt: null }, select: { id: true, filename: true } } },
    });
    if (!job) throw new NotFoundException("No encontramos ese pedido");
    const tooLate = () => new ConflictException("Este pedido ya no se puede modificar desde la app: escribinos por el chat.");
    if (!isCustomerEditable(job.status)) throw tooLate();
    if (file) checkUpload(file);
    if (file && !input.fileMode) throw new BadRequestException("Elegí si el archivo reemplaza al anterior o se suma");
    const variant = input.variant ? await this.prisma.sectorVariant.findFirst({ where: { id: input.variant, sectorId: job.sectorId, active: true }, select: { id: true, name: true } }) : null;
    if (input.variant && !variant) throw new BadRequestException("Esa opción de impresión no es de este servicio");

    const specs = specsOf(job.requestedSpecs);
    const stored = file ? await storeUpload(this.storage, `app/${customerId}`, file) : null;
    const replace = stored !== null && input.fileMode === "replace";
    const plan = planJobEdit(
      { status: job.status, measure: job.measure, copies: typeof specs.copies === "number" ? specs.copies : null, variant: job.variant },
      {
        widthCm: input.widthCm,
        heightCm: input.heightCm,
        copies: input.copies,
        variant: variant ?? undefined,
        note: input.note,
        file: stored && input.fileMode ? { name: stored.name, mode: input.fileMode } : undefined,
        replacedFiles: replace ? job.files.map((f) => f.filename) : undefined,
      },
    );
    const { changes } = plan;
    if (!changes.length) throw new BadRequestException("No cambiaste nada");
    const nextSpecs: Specs = {
      ...specs,
      ...(plan.measure ? { measures: [{ raw: plan.measure, widthCm: input.widthCm, heightCm: input.heightCm }] } : {}),
      ...(input.copies !== undefined ? { copies: input.copies } : {}),
      ...(input.note ? { note: [specs.note, input.note].filter(Boolean).join("\n") } : {}),
    };

    await this.prisma.$transaction(async (tx) => {
      // Solo si sigue en el mismo estado: si el taller lo movió mientras tanto, gana el taller.
      const { count } = await tx.jobOrder.updateMany({
        where: { id: job.id, status: job.status },
        data: {
          status: plan.nextStatus,
          requestedSpecs: nextSpecs as Prisma.InputJsonValue,
          ...(plan.measure ? { measure: plan.measure } : {}),
          ...(variant ? { variantId: variant.id } : {}),
          ...(plan.recheckFile ? { fileCheck: Prisma.DbNull } : {}),
        },
      });
      if (count === 0) throw tooLate();
      if (replace) await tx.jobFile.updateMany({ where: { id: { in: job.files.map((f) => f.id) } }, data: { deletedAt: new Date() } });
      if (stored) {
        await tx.jobFile.create({ data: { jobId: job.id, filename: stored.name, storageKey: stored.key!, sizeBytes: BigInt(stored.size!), mime: stored.mime!, checksum: stored.checksum } });
      }
      await tx.jobEvent.create({
        // Sin cambio de paso, el historial lo guarda sin mandar un aviso de estado (como en D-094).
        data: { jobId: job.id, fromStatus: job.status, toStatus: plan.nextStatus, note: `Modificado por el cliente desde la app: ${changes.join(" · ")}`.slice(0, 600), notifiedCustomer: plan.nextStatus === job.status },
      });
      await tx.auditLog.create({
        data: { entity: "JobOrder", entityId: job.id, action: "customer_edit", before: { status: job.status, measure: job.measure, variantId: job.variant?.id ?? null }, after: { status: plan.nextStatus, changes, customerId } },
      });
      const body = `Modifiqué el pedido ${formatJobNumber(job.number)}:\n${changes.join("\n")}`;
      const conv = (await tx.conversation.findUnique({ where: { customerId }, select: { id: true } })) ?? (await tx.conversation.create({ data: { customerId }, select: { id: true } }));
      const attachments = stored ? [{ name: stored.name, key: stored.key, size: stored.size, mime: stored.mime }] : undefined;
      const msg = await tx.message.create({ data: { conversationId: conv.id, direction: "IN", channel: "APP", body, jobId: job.id, attachments } });
      await tx.conversation.update({ where: { id: conv.id }, data: { lastMessageAt: msg.createdAt, lastMessagePreview: body.replace(/\s+/g, " ").slice(0, PREVIEW_CHARS), staffUnread: { increment: 1 } } });
    });
  }
}
