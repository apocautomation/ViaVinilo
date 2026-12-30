import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from "@nestjs/common";
import type { Customer, Prisma } from "@prisma/client";
import { customerSearchText, type MergeResult } from "@viavinilo/contracts";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../prisma/prisma.service";

type Tx = Prisma.TransactionClient;

/** El principal primero: si el cliente no tenía, ese pasa a ser el suyo. */
const PRIMARY_FIRST = [{ isPrimary: "desc" as const }, { createdAt: "asc" as const }];

const appendNote = (notes: string | null, line: string) => (notes ? `${notes}\n${line}` : line);

/** D-203: con DNI o CUIT distintos pueden ser dos personas, y unir no se deshace: primero se corrige la ficha. */
function assertSamePerson(source: Customer, target: Customer) {
  for (const [key, label] of [["dni", "DNI"], ["cuit", "CUIT"]] as const) {
    if (source[key] && target[key] && source[key] !== target[key]) {
      throw new UnprocessableEntityException(`Las dos fichas tienen ${label} distinto. Si es el mismo cliente, borrá el equivocado y volvé a unirlas.`);
    }
  }
}

/** Lo que al cliente le falta lo completa la otra ficha; lo que ya tenía no se pisa. */
function filledFrom(source: Customer, target: Customer) {
  const firstName = target.firstName ?? source.firstName;
  const lastName = target.lastName ?? source.lastName;
  return {
    firstName,
    lastName,
    searchText: customerSearchText({ firstName, lastName }),
    dni: target.dni ?? source.dni,
    cuit: target.cuit ?? source.cuit,
    businessName: target.businessName ?? source.businessName,
    legalName: target.legalName ?? source.legalName,
    taxCondition: target.taxCondition ?? source.taxCondition,
    fiscalAddress: target.fiscalAddress ?? source.fiscalAddress,
    city: target.city ?? source.city,
    province: target.province ?? source.province,
    notificationPrefs: target.notificationPrefs ?? source.notificationPrefs ?? undefined,
  };
}

/**
 * D-195: une un alta pendiente con el cliente que ya existía (el mail no estaba en su ficha y el sistema armó
 * una nueva). D-203: también dos fichas activas del mismo cliente (la importada de Runamatic y la del mail).
 * Todo pasa a la ficha que queda: pedidos, mails, teléfonos, la conversación y, si no tenía, la entrada a la
 * app. La otra se da de baja como en D-142 y queda en la auditoría. Desde ahí, los mails de esa dirección
 * entran a nombre del cliente.
 */
@Injectable()
export class CustomerMergeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async merge(sourceId: string, intoId: string, userId: string): Promise<MergeResult> {
    if (sourceId === intoId) throw new BadRequestException("Elegí otra ficha para unir");
    return this.prisma.$transaction(async (tx) => {
      // Se bloquean las dos, siempre en el mismo orden: dos personas uniendo a la vez no se pisan.
      await tx.$queryRaw`SELECT id FROM "Customer" WHERE id IN (${sourceId}, ${intoId}) ORDER BY id FOR UPDATE`;
      const source = await tx.customer.findFirst({
        where: { id: sourceId, deletedAt: null },
        include: { emails: { orderBy: PRIMARY_FIRST }, phones: { orderBy: PRIMARY_FIRST } },
      });
      const target = await tx.customer.findFirst({
        where: { id: intoId, deletedAt: null },
        include: { emails: { orderBy: PRIMARY_FIRST }, phones: { orderBy: PRIMARY_FIRST } },
      });
      if (!source || !target) throw new NotFoundException("Esa ficha ya no existe. Actualizá la página.");
      if (source.status === "BLOCKED" || target.status === "BLOCKED") throw new UnprocessableEntityException("Una de las dos fichas está bloqueada");
      if (target.status !== "ACTIVE") throw new UnprocessableEntityException("Solo se puede unir con una ficha activa");
      if (source.status === "ACTIVE") assertSamePerson(source, target);

      const jobs = await tx.jobOrder.updateMany({
        where: { customerId: source.id },
        data: { customerId: target.id },
      });
      await this.moveContacts(tx, source, target);
      await this.moveConversation(tx, source.id, target.id);
      await tx.outboundEmail.updateMany({
        where: { customerId: source.id },
        data: { customerId: target.id },
      });
      // Un link de activación del alta no tiene que servir para entrar a la cuenta del cliente.
      await tx.appActivation.deleteMany({ where: { customerId: source.id } });
      await this.moveAppAccess(tx, source, target);

      const emails = source.emails.map((e) => e.email);
      // El DNI y el CUIT se liberan antes de pasarlos: son únicos.
      await tx.customer.update({
        where: { id: source.id },
        data: {
          deletedAt: new Date(),
          dni: null,
          cuit: null,
          internalNotes: appendNote(
            source.internalNotes,
            `Unida al cliente N.º ${target.customerNumber} (D-195, D-203).`,
          ),
        },
      });
      await tx.customer.update({
        where: { id: target.id },
        data: {
          ...filledFrom(source, target),
          internalNotes: appendNote(
            target.internalNotes,
            [
              `Se unió ${source.status === "PENDING" ? "el alta" : "la ficha"} N.º ${source.customerNumber}${emails.length ? ` (${emails.join(", ")})` : ""}.`,
              source.internalNotes,
            ]
              .filter(Boolean)
              .join("\n"),
          ),
        },
      });
      await this.audit.log(
        {
          entity: "Customer",
          entityId: source.id,
          action: "merge",
          userId,
          before: source,
          after: { into: target.id },
        },
        tx,
      );
      await this.audit.log(
        {
          entity: "Customer",
          entityId: target.id,
          action: "merge",
          userId,
          after: { from: source.id, jobs: jobs.count, emails },
        },
        tx,
      );
      return { id: target.id, customerNumber: target.customerNumber, jobs: jobs.count, emails };
    });
  }

  /**
   * D-203: si la ficha que se da de baja usaba la app, sus celulares siguen recibiendo los avisos y, si la otra
   * no tenía contraseña, se queda con la suya. Un alta pendiente nunca pudo entrar: lo suyo se borra.
   */
  private async moveAppAccess(tx: Tx, source: Customer, target: Customer) {
    if (source.status !== "ACTIVE") {
      await tx.pushSubscription.deleteMany({ where: { customerId: source.id } });
      return;
    }
    await tx.pushSubscription.updateMany({ where: { customerId: source.id }, data: { customerId: target.id } });
    if (target.appPasswordSetAt) return;
    // El hash se lee aparte: no tiene que llegar a la auditoría (D-039).
    const access = await tx.customer.findUniqueOrThrow({
      where: { id: source.id },
      select: { appPasswordHash: true, appPasswordSetAt: true, appPasswordTemporary: true },
    });
    await tx.customer.update({ where: { id: target.id }, data: access });
  }

  /** Mails y teléfonos pasan a la ficha real; si no tenía uno principal, el primero que llega lo es. */
  private async moveContacts(
    tx: Tx,
    source: { id: string; emails: { id: string }[]; phones: { id: string }[] },
    target: { id: string; emails: { isPrimary: boolean }[]; phones: { isPrimary: boolean }[] },
  ) {
    const data = { customerId: target.id, isPrimary: false };
    await tx.customerEmail.updateMany({ where: { customerId: source.id }, data });
    await tx.customerPhone.updateMany({ where: { customerId: source.id }, data });
    const [email] = source.emails;
    if (email && !target.emails.some((e) => e.isPrimary))
      await tx.customerEmail.update({ where: { id: email.id }, data: { isPrimary: true } });
    const [phone] = source.phones;
    if (phone && !target.phones.some((p) => p.isPrimary))
      await tx.customerPhone.update({ where: { id: phone.id }, data: { isPrimary: true } });
  }

  /** Cada cliente tiene una sola conversación: si los dos tenían, los mensajes del alta pasan a la del cliente. */
  private async moveConversation(tx: Tx, sourceId: string, targetId: string) {
    const from = await tx.conversation.findUnique({ where: { customerId: sourceId } });
    if (!from) return;
    const to = await tx.conversation.findUnique({ where: { customerId: targetId } });
    if (!to) {
      await tx.conversation.update({ where: { id: from.id }, data: { customerId: targetId } });
      return;
    }
    await tx.message.updateMany({ where: { conversationId: from.id }, data: { conversationId: to.id } });
    const newer = from.lastMessageAt > to.lastMessageAt ? from : to;
    await tx.conversation.update({
      where: { id: to.id },
      data: {
        staffUnread: { increment: from.staffUnread },
        customerUnread: { increment: from.customerUnread },
        needsHuman: to.needsHuman || from.needsHuman,
        needsHumanReason: to.needsHuman ? to.needsHumanReason : from.needsHumanReason,
        receiptAt: to.receiptAt ?? from.receiptAt,
        lastMessageAt: newer.lastMessageAt,
        lastMessagePreview: newer.lastMessagePreview,
      },
    });
    await tx.conversation.delete({ where: { id: from.id } });
  }
}
