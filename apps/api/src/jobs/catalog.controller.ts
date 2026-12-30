import { BadRequestException, ConflictException, Controller, Get, NotFoundException, Param, Patch, Post, Put, Query } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import {
  DELIVERED_DAYS_KEY,
  deliveredDaysSchema,
  DEFAULT_DELIVERED_DAYS,
  type DeliveredDaysSetting,
  FILE_RETENTION_KEY,
  fileRetentionSchema,
  DEFAULT_FILE_RETENTION_DAYS,
  type FileRetentionSetting,
  FILE_CHECK_NOTICES_KEY,
  fileCheckNoticesEnabled,
  fileCheckNoticesSchema,
  formatUrgencyHours,
  nextFileCheckNoticesSetting,
  parseFileCheckNoticesSetting,
  URGENCY_QUOTA_KEY,
  urgencyQuotaSchema,
  type FileCheckNotices,
  type UrgencyQuotaSetting,
} from "@viavinilo/contracts";
import { botToggleSchema, createSectorSchema, createVariantSchema, updateVariantSchema, sectorCodeFromName, sequenceForNewSector, JOB_STATUS_LABELS, updateSectorSchema } from "@viavinilo/contracts";
import { AuditService } from "../audit/audit.service";
import { BranchCanRead, CurrentUser, CustomerAuth, Roles, type AuthUser } from "../auth/decorators";
import { readSetting, writeSetting } from "../common/settings";
import { UrgencyQuotaService } from "../common/urgency-quota.service";
import { ZodBody } from "../common/zod";
import { PrismaService } from "../prisma/prisma.service";
import { SectorAccess } from "./sector-access";

/** Código o SKU repetido en el tablero (D-108, D-117): dice cuál de los dos. */
function duplicateVariant(err: unknown): unknown {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
    const target = String((err.meta as { target?: unknown } | undefined)?.target ?? "");
    return new ConflictException(target.includes("tangoSku") ? "Ese código de Tango ya lo tiene otra opción de este tablero" : "Ese código ya lo usa otra opción de este tablero");
  }
  return err;
}

/** Datos de referencia para el tablero: sectores visibles para el usuario y motivos de error. */
@Controller()
export class CatalogController {
  constructor(
    readonly prisma: PrismaService,
    private readonly access: SectorAccess,
    readonly audit: AuditService,
    private readonly urgency: UrgencyQuotaService,
  ) {}

  /**
   * Control automático del archivo (D-065): si está prendido, un archivo claramente mal pasa solo a
   * "Archivo con error". Apagado, el control igual corre y deja la sugerencia en la tarjeta.
   */
  @Get("settings/file-check")
  async fileCheckSetting() {
    const row = await this.prisma.appSetting.findUnique({ where: { key: "auto-file-error" } });
    const v = row?.value as { enabled?: unknown; since?: unknown } | null;
    return { enabled: v?.enabled === true, since: typeof v?.since === "string" ? v.since : null };
  }

  /** Lo prende o apaga solo el dueño. Al prenderlo vale para los archivos que lleguen desde ese momento. */
  @Put("settings/file-check")
  @Roles("OWNER")
  async setFileCheck(@ZodBody(botToggleSchema) body: { enabled: boolean }, @CurrentUser() user: AuthUser) {
    const before = await this.fileCheckSetting();
    const value = { enabled: body.enabled, since: body.enabled ? new Date().toISOString() : before.since };
    await this.prisma.$transaction(async (tx) => {
      await tx.appSetting.upsert({
        where: { key: "auto-file-error" },
        create: { key: "auto-file-error", value, updatedById: user.id },
        update: { value, updatedById: user.id },
      });
      await this.audit.log({ entity: "AppSetting", entityId: "auto-file-error", action: "update", userId: user.id, before: { enabled: before.enabled }, after: { enabled: body.enabled } }, tx);
    });
    return this.fileCheckSetting();
  }

  /** D-141: los tres mensajes al cliente según el control del archivo, cada uno prendido o apagado. */
  @Get("settings/file-check-notices")
  async fileCheckNotices(): Promise<FileCheckNotices> {
    const row = await this.prisma.appSetting.findUnique({ where: { key: FILE_CHECK_NOTICES_KEY } });
    return fileCheckNoticesEnabled(parseFileCheckNoticesSetting(row?.value));
  }

  /** Solo el dueño. Al prender uno, avisa los archivos que lleguen desde ese momento (no los viejos). */
  @Put("settings/file-check-notices")
  @Roles("OWNER")
  async setFileCheckNotices(@ZodBody(fileCheckNoticesSchema) body: FileCheckNotices, @CurrentUser() user: AuthUser) {
    const row = await this.prisma.appSetting.findUnique({ where: { key: FILE_CHECK_NOTICES_KEY } });
    const before = parseFileCheckNoticesSetting(row?.value);
    const value = nextFileCheckNoticesSetting(before, body, new Date());
    await this.prisma.$transaction(async (tx) => {
      await tx.appSetting.upsert({
        where: { key: FILE_CHECK_NOTICES_KEY },
        create: { key: FILE_CHECK_NOTICES_KEY, value, updatedById: user.id },
        update: { value, updatedById: user.id },
      });
      await this.audit.log({ entity: "AppSetting", entityId: FILE_CHECK_NOTICES_KEY, action: "update", userId: user.id, before: fileCheckNoticesEnabled(before), after: body }, tx);
    });
    return this.fileCheckNotices();
  }

  /** D-184: cuántos días se siguen viendo los entregados en el tablero y en Trabajos por cliente. */
  @Get("settings/delivered-days")
  deliveredDays(): Promise<DeliveredDaysSetting> {
    return readSetting(this.prisma, DELIVERED_DAYS_KEY, deliveredDaysSchema, { days: DEFAULT_DELIVERED_DAYS });
  }

  /** Solo el dueño. Queda auditado. */
  @Put("settings/delivered-days")
  @Roles("OWNER")
  async setDeliveredDays(@ZodBody(deliveredDaysSchema) body: DeliveredDaysSetting, @CurrentUser() user: AuthUser) {
    return writeSetting(this, DELIVERED_DAYS_KEY, await this.deliveredDays(), body, user.id);
  }

  /** D-206: a cuántos días de entregado o cancelado se borran los archivos del pedido. */
  @Get("settings/file-retention")
  fileRetention(): Promise<FileRetentionSetting> {
    return readSetting(this.prisma, FILE_RETENTION_KEY, fileRetentionSchema, { days: DEFAULT_FILE_RETENTION_DAYS });
  }

  /** Solo el dueño. Vale desde la próxima limpieza (03:30). Queda auditado. */
  @Put("settings/file-retention")
  @Roles("OWNER")
  async setFileRetention(@ZodBody(fileRetentionSchema) body: FileRetentionSetting, @CurrentUser() user: AuthUser) {
    return writeSetting(this, FILE_RETENTION_KEY, await this.fileRetention(), body, user.id);
  }

  /** Cupo de urgencia (D-151): el general, el de cada tablero con lo que tiene en curso (D-153) y el horario. */
  @Get("settings/urgency-quota")
  async urgencyQuota() {
    const [setting, boards] = await Promise.all([
      this.urgency.readSetting(),
      // D-156: todos los servicios, también los de Gran Formato, cada uno con su cupo.
      this.prisma.sector.findMany({ where: { active: true }, select: { id: true, code: true, name: true }, orderBy: { name: "asc" } }),
    ]);
    return { ...setting, hoursLabel: formatUrgencyHours(setting), boards: await this.urgency.perBoard(boards) };
  }

  /** Solo el dueño cambia el cupo y el horario del servicio de urgencia (D-151). Queda auditado. */
  @Put("settings/urgency-quota")
  @Roles("OWNER")
  async setUrgencyQuota(@ZodBody(urgencyQuotaSchema) body: UrgencyQuotaSetting, @CurrentUser() user: AuthUser) {
    await writeSetting(this, URGENCY_QUOTA_KEY, await this.urgency.readSetting(), body, user.id);
    return this.urgencyQuota();
  }

  /** Disponibilidad del servicio de urgencia para la app de clientes, en el tablero del servicio elegido (D-151, D-153). */
  @Get("app/urgency")
  @CustomerAuth()
  async appUrgency(@Query("sector") sector?: string) {
    if (!sector) throw new BadRequestException("Elegí el servicio");
    const board = await this.urgency.boardOf({ code: sector }).catch(() => {
      throw new NotFoundException("No encontramos ese servicio");
    });
    const { availability } = await this.urgency.snapshot(board);
    return {
      available: availability.available,
      reason: availability.reason,
      leftMeters: availability.leftMeters,
      hoursLabel: availability.hoursLabel,
      message: availability.message,
    };
  }

  /** Todos los tableros, también los desactivados, para administrarlos (D-064). */
  @Get("sectors/all")
  @Roles("OWNER")
  async allSectors() {
    const sectors = await this.prisma.sector.findMany({
      orderBy: { name: "asc" },
      include: {
        _count: { select: { jobs: true } },
        mailbox: { select: { lastError: true } },
        stages: { orderBy: { position: "asc" } },
        variants: { orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, code: true, name: true, active: true, sortOrder: true, tangoSku: true, width: true, usableWidth: true } },
      },
    });
    const names = new Map(sectors.map((s) => [s.id, s.name]));
    return sectors.map((s) => ({
      id: s.id,
      code: s.code,
      name: s.name,
      /** Tablero del que es sub-servicio (D-082), o null. */
      parent: s.parentId ? (names.get(s.parentId) ?? null) : null,
      inboxEmail: s.inboxEmail,
      /** Por qué no se está leyendo la casilla (D-207). Un tablero desactivado no se lee. */
      inboxError: s.active ? (s.mailbox?.lastError ?? null) : null,
      active: s.active,
      jobs: s._count.jobs,
      stages: s.stages.map((st) => JOB_STATUS_LABELS[st.status]),
      /** Materiales u opciones de impresión (D-095), también los desactivados. */
      variants: s.variants,
    }));
  }

  /** Agrega un material u opción de impresión a un tablero (D-095). Queda auditado. */
  @Post("sectors/:id/variants")
  @Roles("OWNER")
  async createVariant(
    @Param("id") sectorId: string,
    @ZodBody(createVariantSchema) body: { code: string; name: string; tangoSku?: string | null; width?: string | null; usableWidth?: string | null },
    @CurrentUser() user: AuthUser,
  ) {
    const sector = await this.prisma.sector.findUnique({ where: { id: sectorId }, select: { id: true, _count: { select: { variants: true } } } });
    if (!sector) throw new NotFoundException("Ese tablero no existe");
    try {
      return await this.prisma.$transaction(async (tx) => {
        const v = await tx.sectorVariant.create({
          data: { sectorId, ...body, sortOrder: sector._count.variants + 1 },
          select: { id: true, code: true, name: true, active: true, sortOrder: true, tangoSku: true, width: true, usableWidth: true },
        });
        await this.audit.log({ entity: "SectorVariant", entityId: v.id, action: "create", userId: user.id, after: { sectorId, code: v.code, name: v.name, tangoSku: v.tangoSku } }, tx);
        return v;
      });
    } catch (err) {
      throw duplicateVariant(err);
    }
  }

  /** Cambia el nombre, el código, el orden o lo desactiva (D-095). Desactivado deja de ofrecerse, pero los pedidos lo conservan. */
  @Patch("variants/:id")
  @Roles("OWNER")
  async updateVariant(
    @Param("id") id: string,
    @ZodBody(updateVariantSchema)
    body: { code?: string; name?: string; active?: boolean; sortOrder?: number; tangoSku?: string | null; width?: string | null; usableWidth?: string | null },
    @CurrentUser() user: AuthUser,
  ) {
    const before = await this.prisma.sectorVariant.findUnique({ where: { id } });
    if (!before) throw new NotFoundException("Esa opción no existe");
    try {
      return await this.prisma.$transaction(async (tx) => {
        const v = await tx.sectorVariant.update({ where: { id }, data: body, select: { id: true, code: true, name: true, active: true, sortOrder: true, tangoSku: true, width: true, usableWidth: true }, });
        await this.audit.log(
          { entity: "SectorVariant", entityId: id, action: "update", userId: user.id, before: { code: before.code, name: before.name, active: before.active, tangoSku: before.tangoSku }, after: { code: v.code, name: v.name, active: v.active, tangoSku: v.tangoSku } },
          tx,
        );
        return v;
      });
    } catch (err) {
      throw duplicateVariant(err);
    }
  }

  /** Materiales activos de un tablero, para elegir en la app al mandar un trabajo (D-095). */
  @Get("app/sectors/:code/variants")
  @CustomerAuth()
  async appVariants(@Param("code") code: string) {
    if (!/^[A-Z][A-Z0-9_]{1,29}$/.test(code)) throw new BadRequestException("Tablero inválido");
    return this.prisma.sectorVariant.findMany({
      where: { active: true, sector: { code, active: true } },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, code: true, name: true },
    });
  }

  /**
   * Crea un tablero (D-064). Nace con los pasos comunes (o con "En proceso de calandra"). Si tiene
   * casilla, los mails que lleguen ahí crean pedidos en este tablero. Lo usan el bot y la app.
   */
  @Post("sectors")
  @Roles("OWNER")
  async createSector(@ZodBody(createSectorSchema) body: { name: string; inboxEmail?: string; withCalender: boolean }, @CurrentUser() user: AuthUser) {
    const code = sectorCodeFromName(body.name);
    if (code.length < 2) throw new ConflictException("Poné un nombre con letras o números");
    await this.assertOwnDomain(body.inboxEmail);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const sector = await tx.sector.create({
          data: {
            code,
            name: body.name,
            inboxEmail: body.inboxEmail ?? null,
            stages: { create: sequenceForNewSector(body.withCalender).map((status, i) => ({ status, position: i + 1 })) },
          },
        });
        await this.audit.log({ entity: "Sector", entityId: sector.id, action: "create", userId: user.id, after: { code, name: body.name, inboxEmail: body.inboxEmail ?? null } }, tx);
        return { id: sector.id, code: sector.code, name: sector.name };
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        throw new ConflictException("Ya existe un tablero con ese nombre o con esa casilla");
      }
      throw err;
    }
  }

  /**
   * D-207: la casilla de un tablero es del mismo dominio que las demás. Los mails de esos dominios se toman
   * como del equipo: con un @gmail.com cargado, los clientes de Gmail dejarían de crear pedidos.
   */
  private async assertOwnDomain(email: string | null | undefined) {
    if (!email) return;
    const domainOf = (address: string) => address.slice(address.lastIndexOf("@") + 1).toLowerCase();
    const inboxes = await this.prisma.sector.findMany({ where: { inboxEmail: { not: null } }, select: { inboxEmail: true } });
    const own = [...new Set(inboxes.map((s) => domainOf(s.inboxEmail!)))];
    if (own.length && !own.includes(domainOf(email))) throw new BadRequestException(`Tiene que ser una casilla de ${own.map((d) => `@${d}`).join(" o ")}`);
  }

  /** Renombra, cambia la casilla o desactiva un tablero. Desactivado no se borra: sus pedidos quedan. */
  @Patch("sectors/:id")
  @Roles("OWNER")
  async updateSector(
    @Param("id") id: string,
    @ZodBody(updateSectorSchema) body: { name?: string; inboxEmail?: string | null; active?: boolean },
    @CurrentUser() user: AuthUser,
  ) {
    const before = await this.prisma.sector.findUnique({ where: { id } });
    if (!before) throw new NotFoundException("No encontramos ese tablero");
    await this.assertOwnDomain(body.inboxEmail);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const after = await tx.sector.update({ where: { id }, data: body });
        if (after.inboxEmail !== before.inboxEmail) {
          // D-207: el UID es de la casilla anterior. En la nueva es otro mail: la respuesta se colgaría del hilo de otro cliente.
          await tx.message.updateMany({ where: { sectorId: id, mailUid: { not: null } }, data: { mailUid: null } });
          await tx.mailboxState.updateMany({ where: { sectorId: id }, data: { lastError: null } });
        }
        await this.audit.log(
          {
            entity: "Sector",
            entityId: id,
            action: "update",
            userId: user.id,
            before: { name: before.name, inboxEmail: before.inboxEmail, active: before.active },
            after: { name: after.name, inboxEmail: after.inboxEmail, active: after.active },
          },
          tx,
        );
        return { id: after.id, code: after.code, name: after.name, inboxEmail: after.inboxEmail, active: after.active };
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") throw new ConflictException("Esa casilla ya la usa otro tablero");
      throw err;
    }
  }

  /** Tableros activos para la app de clientes: a cuál mandar un archivo (D-064). */
  @Get("app/sectors")
  @CustomerAuth()
  appSectors() {
    // D-082: de un tablero con sub-servicios se ofrecen los sub-servicios, no el tablero general.
    return this.prisma.sector.findMany({
      where: { active: true, children: { none: { active: true } } },
      orderBy: { name: "asc" },
      select: { code: true, name: true, inboxEmail: true },
    });
  }

  @Get("sectors")
  @BranchCanRead()
  async sectors(@CurrentUser() user: AuthUser) {
    const allowed = await this.access.allowedSectorIds(user);
    const sectors = await this.prisma.sector.findMany({
      // D-082: se listan los tableros; los sub-servicios se ven dentro del suyo. Quien solo tiene un
      // sub-servicio (por ejemplo Látex) entra por el tablero que lo contiene.
      where: {
        active: true,
        parentId: null,
        ...(allowed === "all" ? {} : { OR: [{ id: { in: allowed } }, { children: { some: { id: { in: allowed }, active: true } } }] }),
      },
      include: { stages: { orderBy: { position: "asc" } }, children: { where: { active: true }, orderBy: { name: "asc" }, select: { id: true, code: true, name: true } } },
      orderBy: { name: "asc" },
    });
    return sectors.map((s) => ({
      id: s.id,
      code: s.code,
      name: s.name,
      services: s.children.filter((c) => allowed === "all" || allowed.includes(c.id)).map((c) => ({ code: c.code, name: c.name })),
      stages: s.stages.map((st) => ({ status: st.status, label: JOB_STATUS_LABELS[st.status] })),
    }));
  }

  @Get("file-error-reasons")
  reasons() {
    return this.prisma.fileErrorReason.findMany({
      where: { active: true },
      orderBy: { sortOrder: "asc" },
      select: { id: true, code: true, label: true },
    });
  }
}
