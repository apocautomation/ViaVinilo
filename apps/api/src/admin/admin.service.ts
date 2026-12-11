import { ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from "@nestjs/common";
import { Prisma, type UserRole } from "@prisma/client";
import {
  ALERTS_SETTING_KEY,
  alertSettingsSchema,
  BRANCH_CONTACTS_SETTING_KEY,
  branchContactsSchema,
  branchRoleError,
  type createUserSchema,
  DEFAULT_ALERT_SETTINGS,
  isBranchUser,
  DEFAULT_BRANCH_CONTACTS,
  sectorCodeFromName,
  type AlertSettings,
  type BranchContacts,
  type updateUserSchema,
} from "@viavinilo/contracts";
import type { z } from "zod";
import { AuditService } from "../audit/audit.service";
import { readSetting } from "../common/settings";
import { hashPassword } from "../auth/password";
import { StaffActivationService } from "../auth/staff-activation.service";
import { PrismaService } from "../prisma/prisma.service";

const userSelect = {
  id: true,
  name: true,
  email: true,
  roles: true,
  canSeeBilling: true,
  stages: true,
  branch: true,
  seesBothBranches: true,
  active: true,
  createdAt: true,
  passwordHash: true,
  sectors: { select: { sector: { select: { id: true, code: true, name: true } } } },
} satisfies Prisma.UserSelect;

/**
 * D-133: roles sin repetir y la sucursal, que se guarda solo para el rol Sucursal (que la necesita y va
 * solo). La sucursal no ve los totales en pesos.
 */
function checkedAccess(requested: UserRole[], branch: string | null | undefined, seesBothBranches: boolean) {
  const roles = [...new Set(requested)];
  const problem = branchRoleError(roles, branch);
  if (problem) throw new UnprocessableEntityException(problem);
  // D-186: ver las dos sucursales solo tiene sentido para el rol Sucursal.
  return isBranchUser({ roles }) ? { roles, branch: branch ?? null, seesBothBranches, canSeeBilling: false } : { roles, branch: null, seesBothBranches: false };
}

type CreateUser = z.output<typeof createUserSchema>;
type UpdateUser = z.output<typeof updateUserSchema>;

/**
 * Configuración del ERP (D-067): usuarios, máquinas, motivos de error y avisos. Todo lo hace el
 * dueño y queda en auditoría. Nunca se guarda ni se devuelve una contraseña en claro.
 */
@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly activation: StaffActivationService,
  ) {}

  // ───────────── Usuarios ─────────────

  /** Nunca sale el hash: solo si ya tiene contraseña y si tiene una invitación vigente (D-114). */
  private shape(u: Prisma.UserGetPayload<{ select: typeof userSelect }>, invitePending = false) {
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      roles: u.roles,
      canSeeBilling: u.canSeeBilling,
      stages: u.stages,
      branch: u.branch,
      seesBothBranches: u.seesBothBranches,
      active: u.active,
      createdAt: u.createdAt,
      sectors: u.sectors.map((s) => s.sector),
      loginReady: u.passwordHash !== null,
      invitePending,
    };
  }

  async users() {
    const rows = await this.prisma.user.findMany({ where: { deletedAt: null }, orderBy: [{ active: "desc" }, { name: "asc" }], select: userSelect });
    const pending = await this.activation.pending(rows.map((u) => u.id));
    return rows.map((u) => this.shape(u, pending.has(u.id)));
  }

  /**
   * Sin contraseña (lo recomendado, D-114), la persona recibe un mail con un link para crearla. Con
   * contraseña, se la pasa el dueño en persona.
   */
  async createUser(
    input: CreateUser,
    actorId: string,
  ) {
    const access = checkedAccess(input.roles, input.branch, input.seesBothBranches);
    const passwordHash = input.password ? await hashPassword(input.password) : null;
    try {
      return await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            name: input.name,
            email: input.email,
            canSeeBilling: input.canSeeBilling,
            stages: input.stages,
            ...access,
            passwordHash,
            sectors: { create: input.sectorIds.map((sectorId) => ({ sectorId })) },
          },
          select: userSelect,
        });
        await this.audit.log(
          { entity: "User", entityId: user.id, action: "create", userId: actorId, after: { email: user.email, roles: user.roles, branch: user.branch, sectors: input.sectorIds.length, invited: !passwordHash } },
          tx,
        );
        if (!passwordHash) await this.activation.createAndQueue(user, tx);
        return this.shape(user, !passwordHash);
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") throw new ConflictException("Ya hay un usuario con ese email");
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2003") throw new UnprocessableEntityException("Uno de los tableros no existe");
      throw err;
    }
  }

  /** Siempre tiene que quedar al menos un dueño activo, y nadie se saca a sí mismo el acceso. */
  private async guardOwners(targetId: string, actorId: string, next: { roles?: UserRole[]; active?: boolean }) {
    const target = await this.prisma.user.findFirst({ where: { id: targetId, deletedAt: null } });
    if (!target) throw new NotFoundException("No encontramos ese usuario");
    const willBeOwner = (next.roles ?? target.roles).includes("OWNER") && (next.active ?? target.active);
    const isOwnerNow = target.roles.includes("OWNER") && target.active;
    if (isOwnerNow && !willBeOwner) {
      if (targetId === actorId) throw new UnprocessableEntityException("No podés sacarte a vos mismo el rol de dueño ni desactivarte");
      const others = await this.prisma.user.count({ where: { id: { not: targetId }, active: true, deletedAt: null, roles: { has: "OWNER" } } });
      if (others === 0) throw new UnprocessableEntityException("Tiene que quedar al menos un dueño activo");
    }
    return target;
  }

  async updateUser(
    id: string,
    input: UpdateUser,
    actorId: string,
  ) {
    const before = await this.guardOwners(id, actorId, input);
    const { sectorIds, branch: requested, seesBothBranches, ...data } = input;
    const access = checkedAccess(input.roles ?? before.roles, requested === undefined ? before.branch : requested, seesBothBranches ?? before.seesBothBranches);
    try {
      return await this.prisma.$transaction(async (tx) => {
        if (sectorIds) {
          await tx.userSector.deleteMany({ where: { userId: id } });
          await tx.userSector.createMany({ data: sectorIds.map((sectorId) => ({ userId: id, sectorId })) });
        }
        const user = await tx.user.update({ where: { id }, data: { ...data, ...access }, select: userSelect });
        await this.audit.log(
          {
            entity: "User",
            entityId: id,
            action: "update",
            userId: actorId,
            before: { name: before.name, email: before.email, roles: before.roles, stages: before.stages, branch: before.branch, seesBothBranches: before.seesBothBranches, canSeeBilling: before.canSeeBilling, active: before.active },
            after: { name: user.name, email: user.email, roles: user.roles, stages: user.stages, branch: user.branch, seesBothBranches: user.seesBothBranches, canSeeBilling: user.canSeeBilling, active: user.active, ...(sectorIds ? { sectors: sectorIds.length } : {}) },
          },
          tx,
        );
        return this.shape(user);
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") throw new ConflictException("Ya hay un usuario con ese email");
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2003") throw new UnprocessableEntityException("Uno de los tableros no existe");
      throw err;
    }
  }

  /** Vuelve a mandar la invitación (D-114): anula el link anterior. Sirve también para "olvidé la contraseña". */
  async invite(id: string, actorId: string) {
    const user = await this.prisma.user.findFirst({ where: { id, deletedAt: null }, select: { id: true, name: true, email: true, active: true } });
    if (!user) throw new NotFoundException("No encontramos ese usuario");
    if (!user.active) throw new UnprocessableEntityException("El usuario está desactivado: activalo antes de invitarlo");
    await this.prisma.$transaction(async (tx) => {
      await this.activation.createAndQueue(user, tx);
      await this.audit.log({ entity: "User", entityId: id, action: "invite", userId: actorId }, tx);
    });
    return { ok: true };
  }

  async setPassword(id: string, password: string, actorId: string) {
    const user = await this.prisma.user.findFirst({ where: { id, deletedAt: null } });
    if (!user) throw new NotFoundException("No encontramos ese usuario");
    const passwordHash = await hashPassword(password);
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id }, data: { passwordHash } });
      // En la auditoría queda que se cambió y quién lo hizo; nunca la contraseña.
      await this.audit.log({ entity: "User", entityId: id, action: "set_password", userId: actorId }, tx);
    });
    return { ok: true };
  }

  // ───────────── Máquinas ─────────────

  async machines() {
    const rows = await this.prisma.machine.findMany({
      orderBy: [{ active: "desc" }, { name: "asc" }],
      include: { sectors: { select: { sector: { select: { id: true, name: true } } } }, _count: { select: { jobs: true } } },
    });
    return rows.map((m) => ({ id: m.id, name: m.name, active: m.active, jobs: m._count.jobs, sectors: m.sectors.map((s) => s.sector) }));
  }

  async createMachine(input: { name: string; sectorIds: string[] }, actorId: string) {
    try {
      const m = await this.prisma.$transaction(async (tx) => {
        const machine = await tx.machine.create({ data: { name: input.name, sectors: { create: input.sectorIds.map((sectorId) => ({ sectorId })) } } });
        await this.audit.log({ entity: "Machine", entityId: machine.id, action: "create", userId: actorId, after: { name: machine.name } }, tx);
        return machine;
      });
      return { id: m.id };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") throw new ConflictException("Ya hay una máquina con ese nombre");
      throw err;
    }
  }

  async updateMachine(id: string, input: { name?: string; sectorIds?: string[]; active?: boolean }, actorId: string) {
    const before = await this.prisma.machine.findUnique({ where: { id } });
    if (!before) throw new NotFoundException("No encontramos esa máquina");
    const { sectorIds, ...data } = input;
    try {
      await this.prisma.$transaction(async (tx) => {
        if (sectorIds) {
          await tx.machineSector.deleteMany({ where: { machineId: id } });
          await tx.machineSector.createMany({ data: sectorIds.map((sectorId) => ({ machineId: id, sectorId })) });
        }
        const after = await tx.machine.update({ where: { id }, data });
        await this.audit.log(
          { entity: "Machine", entityId: id, action: "update", userId: actorId, before: { name: before.name, active: before.active }, after: { name: after.name, active: after.active } },
          tx,
        );
      });
      return { ok: true };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") throw new ConflictException("Ya hay una máquina con ese nombre");
      throw err;
    }
  }

  // ───────────── Motivos de error ─────────────

  errorReasons() {
    return this.prisma.fileErrorReason.findMany({ orderBy: [{ active: "desc" }, { sortOrder: "asc" }], select: { id: true, code: true, label: true, onHold: true, active: true } });
  }

  async createErrorReason({ label, onHold }: { label: string; onHold: boolean }, actorId: string) {
    const last = await this.prisma.fileErrorReason.aggregate({ _max: { sortOrder: true } });
    try {
      const r = await this.prisma.fileErrorReason.create({ data: { code: sectorCodeFromName(label), label, onHold, sortOrder: (last._max.sortOrder ?? 0) + 1 } });
      await this.audit.log({ entity: "FileErrorReason", entityId: r.id, action: "create", userId: actorId, after: { label, onHold } });
      return { id: r.id };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") throw new ConflictException("Ese motivo ya existe");
      throw err;
    }
  }

  async updateErrorReason(id: string, input: { label?: string; active?: boolean; onHold?: boolean }, actorId: string) {
    const before = await this.prisma.fileErrorReason.findUnique({ where: { id } });
    if (!before) throw new NotFoundException("No encontramos ese motivo");
    const after = await this.prisma.fileErrorReason.update({ where: { id }, data: input });
    await this.audit.log({ entity: "FileErrorReason", entityId: id, action: "update", userId: actorId, before: { label: before.label, active: before.active, onHold: before.onHold }, after: { label: after.label, active: after.active, onHold: after.onHold } });
    return { ok: true };
  }

  // ───────────── Avisos de la campanita ─────────────

  alertSettings(): Promise<AlertSettings> {
    return readSetting(this.prisma, ALERTS_SETTING_KEY, alertSettingsSchema, DEFAULT_ALERT_SETTINGS);
  }

  async setAlertSettings(value: AlertSettings, actorId: string) {
    return this.writeSetting(ALERTS_SETTING_KEY, await this.alertSettings(), value, actorId);
  }

  // ───────────── Contacto de las sucursales (D-119) ─────────────

  branchContacts(): Promise<BranchContacts> {
    return readSetting(this.prisma, BRANCH_CONTACTS_SETTING_KEY, branchContactsSchema, DEFAULT_BRANCH_CONTACTS);
  }

  async setBranchContacts(value: BranchContacts, actorId: string) {
    return this.writeSetting(BRANCH_CONTACTS_SETTING_KEY, await this.branchContacts(), value, actorId);
  }

  /** Guarda una configuración del dueño y deja en auditoría cómo estaba antes. */
  private async writeSetting<T extends Prisma.InputJsonObject>(key: string, before: T, value: T, actorId: string): Promise<T> {
    await this.prisma.$transaction(async (tx) => {
      await tx.appSetting.upsert({ where: { key }, create: { key, value, updatedById: actorId }, update: { value, updatedById: actorId } });
      await this.audit.log({ entity: "AppSetting", entityId: key, action: "update", userId: actorId, before, after: value }, tx);
    });
    return value;
  }
}
