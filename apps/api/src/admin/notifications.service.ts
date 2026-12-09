import { Injectable } from "@nestjs/common";
import { BEFORE_QUOTE_STATUSES } from "@viavinilo/contracts";
import type { AuthUser } from "../auth/decorators";
import { PrismaService } from "../prisma/prisma.service";
import { AdminService } from "./admin.service";

export interface Notice {
  kind: "needs_human" | "receipt" | "unattended" | "unread" | "file_problem" | "unquoted" | "pending_signup" | "app_signup";
  /** urgent: hay que atenderlo ya · normal: para tener en cuenta */
  level: "urgent" | "normal";
  title: string;
  detail: string;
  href: string;
  count: number;
  /** Hace ruido en el ERP cuando aumenta (D-128): piden un asesor, comprobantes y mensajes nuevos. */
  loud: boolean;
}

/**
 * Avisos de la campanita (D-067). Se calculan al momento con lo que hay en el sistema: no se guarda
 * una bandeja aparte. Atención y el dueño ven todo; producción, solo los pedidos de sus tableros.
 * Los tiempos ("sin atención hace más de…") se configuran en Configuración → Avisos.
 */
@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly admin: AdminService,
  ) {}

  async forUser(user: AuthUser, now = new Date()): Promise<{ total: number; items: Notice[] }> {
    const settings = await this.admin.alertSettings();
    const seesAll = user.roles.includes("OWNER") || user.roles.includes("ATTENTION");
    const sectorIds = seesAll ? null : (await this.prisma.userSector.findMany({ where: { userId: user.id }, select: { sectorId: true } })).map((s) => s.sectorId);
    const jobScope = sectorIds ? { sectorId: { in: sectorIds } } : {};
    const ago = (ms: number) => new Date(now.getTime() - ms);
    const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
    const items: Notice[] = [];
    // D-128: desde la fecha elegida en Configuración; antes, el atraso de lo que se atendió por fuera del ERP.
    const since = settings.countSince ? new Date(`${settings.countSince}T00:00:00-03:00`) : null;
    const after = (ms: number) => ({ lt: ago(ms), ...(since ? { gte: since } : {}) });
    const recent = since ? { gte: since } : undefined;

    if (seesAll) {
      // D-139: las altas pedidas desde la app avisan enseguida, en su propio aviso.
      const appSignupIds = (await this.prisma.auditLog.findMany({ where: { entity: "Customer", action: "signup_request", createdAt: recent }, select: { entityId: true } })).map((a) => a.entityId);
      const [needsHuman, receipts, unattended, unread, pendingSignups, appSignups] = await Promise.all([
        this.prisma.conversation.count({ where: { needsHuman: true, lastMessageAt: recent } }),
        this.prisma.conversation.count({ where: { receiptAt: since ? { gte: since } : { not: null } } }),
        this.prisma.conversation.count({ where: { staffUnread: { gt: 0 }, lastMessageAt: after(settings.unansweredMinutes * 60_000) } }),
        this.prisma.conversation.count({ where: { staffUnread: { gt: 0 }, lastMessageAt: recent } }),
        // D-142: las altas pendientes avisan apenas llegan (antes, recién después de unas horas).
        this.prisma.customer.count({ where: { status: "PENDING", deletedAt: null, id: { notIn: appSignupIds }, createdAt: recent } }),
        this.prisma.customer.findMany({ where: { status: "PENDING", deletedAt: null, id: { in: appSignupIds } }, select: { id: true } }),
      ]);
      if (needsHuman) {
        items.push({ kind: "needs_human", level: "urgent", loud: true, title: plural(needsHuman, "chat pide un asesor", "chats piden un asesor"), detail: "El bot los derivó o el cliente pidió hablar con una persona.", href: "/ventas/conversaciones", count: needsHuman });
      }
      if (receipts) {
        items.push({ kind: "receipt", level: "urgent", loud: true, title: plural(receipts, "comprobante recibido", "comprobantes recibidos"), detail: "Clientes que mandaron el comprobante de la seña: registrala en el pedido.", href: "/ventas/conversaciones", count: receipts });
      }
      if (unattended) {
        items.push({ kind: "unattended", level: "urgent", loud: false, title: plural(unattended, "chat sin atención", "chats sin atención"), detail: `Tienen mensajes sin leer hace más de ${settings.unansweredMinutes} minutos.`, href: "/ventas/conversaciones", count: unattended });
      }
      if (unread - unattended > 0) {
        items.push({ kind: "unread", level: "normal", loud: true, title: plural(unread - unattended, "chat con mensajes nuevos", "chats con mensajes nuevos"), detail: "Mensajes de clientes sin leer.", href: "/ventas/conversaciones", count: unread - unattended });
      }
      if (appSignups.length) {
        // D-139: con una sola, el aviso abre su ficha; con varias, la pestaña de altas pendientes.
        const href = appSignups.length === 1 ? `/ventas/clientes/${appSignups[0]!.id}` : "/ventas/clientes?tab=pendientes";
        items.push({ kind: "app_signup", level: "normal", loud: true, title: plural(appSignups.length, "alta pedida desde la app", "altas pedidas desde la app"), detail: "Revisá los datos y aprobala: al aprobarla le llega la clave temporal.", href, count: appSignups.length });
      }
      if (pendingSignups) {
        items.push({ kind: "pending_signup", level: "normal", loud: false, title: plural(pendingSignups, "alta pendiente", "altas pendientes"), detail: "Llegaron por mail de gente que todavía no es cliente: revisalas y aprobalas.", href: "/ventas/clientes?tab=pendientes", count: pendingSignups });
      }
    }

    const [fileProblems, unquoted] = await Promise.all([
      this.prisma.jobOrder.count({ where: { ...jobScope, deletedAt: null, status: { in: [...BEFORE_QUOTE_STATUSES] }, createdAt: recent, fileCheck: { path: ["verdict"], equals: "error" } } }),
      // D-168: descargado y preparado tampoco tienen precio.
      this.prisma.jobOrder.count({ where: { ...jobScope, deletedAt: null, status: { in: [...BEFORE_QUOTE_STATUSES] }, createdAt: after(settings.unquotedHours * 3_600_000) } }),
    ]);
    if (fileProblems) {
      items.push({ kind: "file_problem", level: "urgent", loud: false, title: plural(fileProblems, "pedido con archivo con problema", "pedidos con archivo con problema"), detail: "El control automático encontró resolución muy baja.", href: "/ventas/pedidos", count: fileProblems });
    }
    if (unquoted) {
      items.push({ kind: "unquoted", level: "normal", loud: false, title: plural(unquoted, "pedido sin cotizar", "pedidos sin cotizar"), detail: `Sin cotizar hace más de ${settings.unquotedHours} horas.`, href: "/ventas/pedidos", count: unquoted });
    }

    const order = { urgent: 0, normal: 1 };
    items.sort((a, b) => order[a.level] - order[b.level]);
    return { total: items.reduce((n, i) => n + i.count, 0), items };
  }
}
