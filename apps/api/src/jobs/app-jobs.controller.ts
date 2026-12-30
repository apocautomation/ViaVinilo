import { ConflictException, Controller, ForbiddenException, Get, HttpCode, Injectable, NotFoundException, Param, ParseIntPipe, Post, UploadedFile, UseGuards, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { Throttle, ThrottlerGuard } from "@nestjs/throttler";
import { Prisma, type JobStatus } from "@prisma/client";
import {
  ALERTS_SETTING_KEY,
  alertSettingsSchema,
  BRANCH_CONTACTS_SETTING_KEY,
  branchContactsSchema,
  canAddFile,
  cancelBlockedFor,
  customerStatus,
  customerSteps,
  CUSTOMER_CANCELLABLE,
  CUSTOMER_HIDEABLE,
  DEFAULT_ALERT_SETTINGS,
  DEFAULT_BRANCH_CONTACTS,
  jobBranch,
  jobMeters,
  fileErrorState,
  formatBytes,
  formatJobNumber,
  isCustomerCancellable,
  isCustomerEditable,
  isCustomerHideable,
  jobEditSchema,
  MAX_UPLOAD_BYTES,
  PICKUP_LABELS,
  reorderSchema,
  URGENT_SERVICE_LABEL,
  type BranchContacts,
  type JobEditInput,
  type ReorderInput,
} from "@viavinilo/contracts";
import { CurrentCustomer, CustomerAuth, type AuthCustomer } from "../auth/decorators";
import { readSetting } from "../common/settings";
import { UrgencyQuotaService } from "../common/urgency-quota.service";
import { ZodBody } from "../common/zod";
import type { UploadedFileLike } from "../files/upload";
import { PrismaService } from "../prisma/prisma.service";
import { AppJobEditService } from "./app-job-edit.service";
import { jobTitle } from "./job-title";
import { tellTeam } from "./tell-team";

/** Cuántos pedidos entregados se listan (los más nuevos). */
const DELIVERED_LIMIT = 50;

const jobInclude = {
  sector: { select: { name: true, code: true, stages: { orderBy: { position: "asc" }, select: { status: true } } } },
  files: { where: { deletedAt: null }, orderBy: { createdAt: "asc" }, select: { filename: true, sizeBytes: true, purgedAt: true } },
  variant: { select: { name: true } },
  events: { orderBy: { createdAt: "asc" }, select: { fromStatus: true, toStatus: true, createdAt: true, reason: { select: { label: true } } } },
} satisfies Prisma.JobOrderInclude;

type JobRow = Prisma.JobOrderGetPayload<{ include: typeof jobInclude }>;

/**
 * Un cancelado se vuelve a pedir con su mismo archivo (D-075), mientras se guarde (D-206). Uno que nunca tuvo
 * archivo (mandó un link) también.
 */
const filesPurged = (files: readonly { purgedAt: Date | null }[]) => files.some((f) => f.purgedAt !== null);

/** Los pedidos que el cliente ve en su app: los suyos, menos los que borró (D-190). */
const visibleToCustomer = (customerId: string) => ({ customerId, deletedAt: null, hiddenByCustomerAt: null }) satisfies Prisma.JobOrderWhereInput;

/** Copias que pidió el cliente en el formulario de Enviar o al modificar el pedido (D-087, D-120). */
const copiesOf = (specs: Prisma.JsonValue | null): number | null => {
  const copies = specs && typeof specs === "object" && !Array.isArray(specs) ? specs.copies : null;
  return typeof copies === "number" ? copies : null;
};

/**
 * Lo que el cliente ve de sus pedidos en la app (contrato E1: "seguimiento automático en la app a
 * partir de los estados de producción"). Sale directo del tablero: mismo estado, medida, precio y
 * hora estimada. Nunca notas internas, ni quién lo movió, ni datos de otros clientes.
 */
@Injectable()
export class AppJobsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly urgency: UrgencyQuotaService,
  ) {}

  private shape(job: JobRow, contacts: BranchContacts) {
    // Con el alta pendiente (D-014) o el archivo descargado o preparado (D-168), para él está "recibido".
    const status = customerStatus(job.status);
    const steps = customerSteps(
      job.sector.stages.map((s) => s.status),
      job.depositRequired,
    );
    const lastError = job.events.findLast((e) => e.toStatus === "FILE_ERROR");
    const fileError = fileErrorState({ status: job.status, onHold: job.onHold, lastError: lastError && { note: null, reason: lastError.reason } });
    // De cada estado, la última vez que el pedido pasó por ahí.
    const history = new Map<string, Date>();
    // Un evento sin cambio de paso (urgencia, precio corregido) no mueve la fecha del paso.
    // Descargar o preparar el archivo no le cambia el paso al cliente: "recibido" conserva su fecha.
    for (const e of job.events) {
      const to = customerStatus(e.toStatus);
      if (!e.fromStatus || customerStatus(e.fromStatus) !== to) history.set(to, e.createdAt);
    }
    if (!history.has("RECEIVED")) history.set("RECEIVED", job.createdAt);
    return {
      id: String(job.number),
      num: formatJobNumber(job.number),
      sector: job.sector.name,
      desc: jobTitle(job) ?? "",
      measure: job.measure ?? "",
      /** Material u opción de impresión (D-095). */
      material: job.variant?.name ?? null,
      status,
      steps,
      amount: job.quotedAmount?.toString() ?? null,
      depositRequired: job.depositRequired,
      depositAmount: job.depositAmount?.toString() ?? null,
      depositPaid: job.depositPaidAt !== null,
      readyAt: job.estimatedReadyAt,
      /** Dónde lo retira (D-083): lo que eligió o, si no eligió, la sucursal del servicio. */
      pickup: PICKUP_LABELS[jobBranch({ pickupBranch: job.pickupBranch, sectorCode: job.sector.code })],
      canCancel: isCustomerCancellable(job.status),
      /** "Modificar este pedido" (D-120): solo en "Archivo recibido" (D-159). */
      canEdit: isCustomerEditable(job.status),
      /** Para elegir otro material del mismo servicio (D-120). */
      sectorCode: job.sector.code,
      copies: copiesOf(job.requestedSpecs),
      cancelBlocked: cancelBlockedFor(job.status, job.sector.code, contacts),
      /** Todavía se le puede sumar o cambiar el archivo (D-094): antes de imprimir. */
      canAddFile: canAddFile(job.status),
      /** Un pedido cancelado se puede volver a pedir (D-075) mientras se guarde su archivo (D-206). */
      canReorder: job.status === "CANCELLED" && !filesPurged(job.files),
      /** "Borrar de mis pedidos" (D-190): solo entregado. */
      canHide: isCustomerHideable(job.status),
      // D-166: en espera no hay nada que corregir; el cliente ve el motivo, no un error.
      error: fileError?.kind === "file" ? (lastError?.reason?.label ?? "Hay que corregir el archivo.") : null,
      onHold: fileError?.kind === "hold" ? fileError.reason : null,
      files: job.files.map((f) => ({ name: f.filename, size: formatBytes(Number(f.sizeBytes)), available: f.purgedAt === null })),
      history: [...history].map(([s, at]) => ({ status: s, at })),
      channel: job.source === "EMAIL" ? "Mail" : job.source === "COUNTER" ? "Mostrador" : "App",
      urgent: job.urgent,
      createdAt: job.createdAt,
    };
  }

  /** Si el cliente ve sus pedidos cancelados: lo decide el dueño en Configuración (D-073, D-075). */
  private async showCancelled(): Promise<boolean> {
    return (await readSetting(this.prisma, ALERTS_SETTING_KEY, alertSettingsSchema, DEFAULT_ALERT_SETTINGS)).showCancelledToCustomer;
  }

  /** WhatsApp y teléfono de cada sucursal (D-119). */
  private contacts(): Promise<BranchContacts> {
    return readSetting(this.prisma, BRANCH_CONTACTS_SETTING_KEY, branchContactsSchema, DEFAULT_BRANCH_CONTACTS);
  }

  async list(customerId: string) {
    const base = visibleToCustomer(customerId);
    const [showCancelled, contacts] = await Promise.all([this.showCancelled(), this.contacts()]);
    const closed: JobStatus[] = showCancelled ? ["DELIVERED", "CANCELLED"] : ["DELIVERED"];
    const [active, finished] = await Promise.all([
      this.prisma.jobOrder.findMany({ where: { ...base, status: { notIn: ["DELIVERED", "CANCELLED"] } }, orderBy: { createdAt: "desc" }, include: jobInclude }),
      this.prisma.jobOrder.findMany({ where: { ...base, status: { in: closed } }, orderBy: { updatedAt: "desc" }, take: DELIVERED_LIMIT, include: jobInclude }),
    ]);
    return { orders: [...active, ...finished].map((j) => this.shape(j, contacts)) };
  }

  async one(customerId: string, number: number) {
    const [showCancelled, contacts] = await Promise.all([this.showCancelled(), this.contacts()]);
    const excludedStatuses: JobStatus[] = showCancelled ? [] : ["CANCELLED"];
    const job = await this.prisma.jobOrder.findFirst({ where: { ...visibleToCustomer(customerId), number, status: { notIn: excludedStatuses } }, include: jobInclude });
    // Mismo error si no existe o si es de otro cliente: no se revela cuál.
    if (!job) throw new NotFoundException("No encontramos ese pedido");
    return this.shape(job, contacts);
  }

  /**
   * El cliente cancela su propio pedido (D-074). Solo si todavía no pasó de "Cotizado". Queda en el
   * historial del pedido y en la auditoría, y el equipo se entera por Conversaciones.
   */
  async cancel(customerId: string, number: number) {
    const job = await this.prisma.jobOrder.findFirst({ where: { number, customerId, deletedAt: null }, select: { id: true, status: true, number: true, sector: { select: { code: true } } } });
    if (!job) throw new NotFoundException("No encontramos ese pedido");
    if (job.status === "CANCELLED") return { ok: true };
    const refuse = async (status: JobStatus) => {
      const blocked = cancelBlockedFor(status, job.sector.code, await this.contacts());
      return new ConflictException(blocked?.text ?? "Este pedido ya no se puede cancelar desde la app.");
    };
    if (!isCustomerCancellable(job.status)) throw await refuse(job.status);

    const cancelled = await this.prisma.$transaction(async (tx) => {
      // Solo si sigue en un estado cancelable: si justo lo imprimieron, no se pisa.
      const { count } = await tx.jobOrder.updateMany({ where: { id: job.id, status: { in: [...CUSTOMER_CANCELLABLE] } }, data: { status: "CANCELLED" } });
      if (count === 0) return false;
      await tx.jobEvent.create({ data: { jobId: job.id, fromStatus: job.status, toStatus: "CANCELLED", note: "Cancelado por el cliente desde la app" } });
      await tx.auditLog.create({ data: { entity: "JobOrder", entityId: job.id, action: "customer_cancel", before: { status: job.status }, after: { status: "CANCELLED", customerId } } });
      await tellTeam(tx, { customerId, jobId: job.id, body: `Cancelé el pedido ${formatJobNumber(job.number)} desde la app.` });
      return true;
    });
    if (!cancelled) {
      // Lo movieron mientras tanto: el motivo es el del estado de ahora.
      const now = await this.prisma.jobOrder.findUniqueOrThrow({ where: { id: job.id }, select: { status: true } });
      if (now.status !== "CANCELLED") throw await refuse(now.status);
    }
    return { ok: true };
  }

  /**
   * El cliente borra de su app un pedido entregado (D-190). Solo lo deja de ver él: el pedido sigue
   * en el tablero, en su historial del ERP y en la facturación. Queda en la auditoría.
   */
  async hide(customerId: string, number: number) {
    const job = await this.prisma.jobOrder.findFirst({ where: { number, customerId, deletedAt: null }, select: { id: true, status: true } });
    if (!job) throw new NotFoundException("No encontramos ese pedido");
    if (!isCustomerHideable(job.status)) throw new ConflictException("Solo podés borrar un pedido que ya se entregó.");
    await this.prisma.$transaction(async (tx) => {
      // Solo si sigue entregado y sin borrar: dos toques seguidos dejan una sola fila de auditoría.
      const hiddenAt = new Date();
      const { count } = await tx.jobOrder.updateMany({ where: { id: job.id, status: { in: CUSTOMER_HIDEABLE }, hiddenByCustomerAt: null }, data: { hiddenByCustomerAt: hiddenAt } });
      if (count === 0) return;
      await tx.auditLog.create({ data: { entity: "JobOrder", entityId: job.id, action: "customer_hide", before: { hiddenByCustomerAt: null }, after: { hiddenByCustomerAt: hiddenAt, customerId } } });
    });
    return { ok: true };
  }

  /**
   * El cliente vuelve a pedir un pedido cancelado (D-075), tal cual o con cambios. Es el mismo pedido,
   * con su número y sus archivos: vuelve a "Archivo recibido" para que el equipo lo revise y lo cotice.
   */
  async reorder(customerId: string, number: number, input: ReorderInput) {
    const customer = await this.prisma.customer.findUnique({ where: { id: customerId }, select: { status: true } });
    if (customer?.status === "BLOCKED") throw new ForbiddenException("Tu cuenta no puede enviar trabajos. Escribinos por el chat.");
    const job = await this.prisma.jobOrder.findFirst({ where: { number, customerId, deletedAt: null }, select: { id: true, sectorId: true, status: true, number: true, urgent: true, measure: true, requestedSpecs: true, files: { where: { deletedAt: null }, select: { purgedAt: true } } } });
    if (!job) throw new NotFoundException("No encontramos ese pedido");
    if (job.status !== "CANCELLED") throw new ConflictException("Este pedido no está cancelado.");
    if (filesPurged(job.files)) throw new ConflictException("Ya no guardamos el archivo de este pedido. Mandalo de nuevo como un pedido nuevo.");

    const measure = input.measure || null;
    const note = input.note || null;
    const wantUrgent = input.urgent === true;
    const changes = [measure && measure !== job.measure ? `Medida: ${measure}` : null, wantUrgent ? URGENT_SERVICE_LABEL : null, note].filter(Boolean).join(" · ");
    const specs = (job.requestedSpecs && typeof job.requestedSpecs === "object" && !Array.isArray(job.requestedSpecs) ? job.requestedSpecs : {}) as Record<string, unknown>;
    // Con una medida nueva, las medidas leídas del pedido original ya no valen para el control automático.
    const nextSpecs = changes ? { ...specs, ...(measure ? { measures: [] } : {}), note: changes } : specs;

    await this.prisma.$transaction(async (tx) => {
      // D-151: al volver a pedir, el cliente elige si va normal o urgente (respetando horario y cupo).
      if (wantUrgent) {
        const meters = jobMeters({ measure: measure ?? job.measure, requestedSpecs: nextSpecs });
        await this.urgency.assertForCustomer(tx, job.sectorId, meters, { excludeJobId: job.id });
      }
      const { count } = await tx.jobOrder.updateMany({
        where: { id: job.id, status: "CANCELLED" },
        data: { status: "RECEIVED", urgent: wantUrgent, fileCheck: Prisma.DbNull, requestedSpecs: nextSpecs as Prisma.InputJsonValue, ...(measure ? { measure } : {}) },
      });
      if (count === 0) throw new ConflictException("Este pedido no está cancelado.");
      await tx.jobEvent.create({ data: { jobId: job.id, fromStatus: "CANCELLED", toStatus: "RECEIVED", note: `Vuelto a pedir por el cliente desde la app${changes ? `, con cambios: ${changes}` : ""}`.slice(0, 600) } });
      await tx.auditLog.create({ data: { entity: "JobOrder", entityId: job.id, action: "customer_reorder", before: { status: "CANCELLED", urgent: job.urgent, measure: job.measure }, after: { status: "RECEIVED", urgent: wantUrgent, measure: measure ?? job.measure, customerId } } });
      await tellTeam(tx, { customerId, jobId: job.id, body: `Volví a pedir el pedido ${formatJobNumber(job.number)} desde la app.${changes ? ` Cambios: ${changes}` : ""}` });
    });
    return { ok: true };
  }
}

@Controller("app/jobs")
@CustomerAuth()
export class AppJobsController {
  constructor(
    private readonly jobs: AppJobsService,
    private readonly edits: AppJobEditService,
  ) {}

  @Get()
  list(@CurrentCustomer() customer: AuthCustomer) {
    return this.jobs.list(customer.id);
  }

  @Get(":number")
  one(@Param("number", ParseIntPipe) number: number, @CurrentCustomer() customer: AuthCustomer) {
    return this.jobs.one(customer.id, number);
  }

  @Post(":number/cancel")
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  cancel(@Param("number", ParseIntPipe) number: number, @CurrentCustomer() customer: AuthCustomer) {
    return this.jobs.cancel(customer.id, number);
  }

  @Post(":number/hide")
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  hide(@Param("number", ParseIntPipe) number: number, @CurrentCustomer() customer: AuthCustomer) {
    return this.jobs.hide(customer.id, number);
  }

  @Post(":number/edit")
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: Number(process.env.APP_UPLOADS_PER_MINUTE ?? 10), ttl: 60_000 } })
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: MAX_UPLOAD_BYTES } }))
  async edit(
    @Param("number", ParseIntPipe) number: number,
    @UploadedFile() file: UploadedFileLike | undefined,
    @ZodBody(jobEditSchema) body: JobEditInput,
    @CurrentCustomer() customer: AuthCustomer,
  ) {
    await this.edits.edit(customer.id, number, body, file);
    return this.jobs.one(customer.id, number);
  }

  @Post(":number/reorder")
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  reorder(@Param("number", ParseIntPipe) number: number, @ZodBody(reorderSchema) body: ReorderInput, @CurrentCustomer() customer: AuthCustomer) {
    return this.jobs.reorder(customer.id, number, body);
  }
}
