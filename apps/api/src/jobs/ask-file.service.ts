import { ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { awaitsCorrectedFile, fileErrorState, LAST_ERROR_SELECT, markedErrorNoticeText, type AskedFileResult } from "@viavinilo/contracts";
import type { AuthUser } from "../auth/decorators";
import { PrismaService } from "../prisma/prisma.service";
import { SectorAccess, branchJobsWhere } from "./sector-access";

const PREVIEW_CHARS = 140;
/** Si ya se le pidió hace menos que esto (otra persona, o el panel abierto de nuevo), no se repite. */
const AGAIN_AFTER_MS = 10 * 60_000;

const askInclude = {
  sector: { select: { code: true, name: true, inboxEmail: true, parent: { select: { inboxEmail: true } } } },
  customer: { include: { emails: { orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }], take: 1 } } },
  events: LAST_ERROR_SELECT,
} satisfies Prisma.JobOrderInclude;
type AskJob = Prisma.JobOrderGetPayload<{ include: typeof askInclude }>;
type AskCustomer = NonNullable<AskJob["customer"]>;

/** La app, si la usa; el mail, si tiene. */
function reachOf(customer: AskCustomer): AskedFileResult {
  return { app: customer.status === "ACTIVE" && customer.appPasswordSetAt !== null, mail: customer.emails.length > 0 };
}

/**
 * D-176: el pedido está en "Archivo con error" y el cliente no mandó el corregido. Con un botón se le
 * vuelve a pedir, con el motivo del error: por la app si la usa y por mail si tiene. Lo manda la persona
 * que tocó el botón, nunca solo, y nunca por WhatsApp (R-NOT-1). Queda en el chat del cliente.
 */
@Injectable()
export class AskFileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: SectorAccess,
  ) {}

  async ask(user: AuthUser, id: string): Promise<AskedFileResult> {
    const { job, customer } = await this.waitingJob(user, id);
    const reach = reachOf(customer);
    if (!reach.app && !reach.mail) throw new UnprocessableEntityException("Este cliente no tiene la app ni un email: pedíselo por teléfono");
    const fileError = fileErrorState({ status: job.status, onHold: job.onHold, lastError: job.events[0] });
    const notice = markedErrorNoticeText(job, { firstName: customer.firstName, fileError });
    const recent = await this.prisma.message.count({
      where: { jobId: job.id, direction: "OUT", authorId: { not: null }, subject: notice.subject, createdAt: { gt: new Date(Date.now() - AGAIN_AFTER_MS) } },
    });
    if (recent > 0) throw new ConflictException("Ya se lo pidieron hace unos minutos");
    // Sale desde la casilla del tablero, como las respuestas del equipo (D-045).
    const from = job.sector.inboxEmail ?? job.sector.parent?.inboxEmail ?? null;
    await this.prisma.$transaction((tx) => this.deliver(tx, { user, jobId: job.id, customer, reach, notice, from }));
    return reach;
  }

  /** El pedido, si espera un archivo corregido y tiene cliente. */
  private async waitingJob(user: AuthUser, id: string): Promise<{ job: AskJob; customer: AskCustomer }> {
    const job = await this.prisma.jobOrder.findFirst({ where: { id, deletedAt: null, AND: [branchJobsWhere(user)] }, include: askInclude });
    if (!job) throw new NotFoundException("No encontramos esa orden");
    await this.access.assert(user, job.sectorId);
    if (!awaitsCorrectedFile(job)) throw new UnprocessableEntityException("Este pedido no está esperando un archivo corregido");
    if (!job.customer || job.customer.deletedAt) throw new UnprocessableEntityException("Este pedido no tiene cliente");
    return { job, customer: job.customer };
  }

  /** Un solo mensaje en el chat del cliente; si tiene mail, el mail va colgado de ese mensaje. */
  private async deliver(
    tx: Prisma.TransactionClient,
    a: { user: AuthUser; jobId: string; customer: AskCustomer; reach: AskedFileResult; notice: { subject: string; text: string }; from: string | null },
  ) {
    const { customer, reach, notice } = a;
    const conv = await tx.conversation.upsert({ where: { customerId: customer.id }, create: { customerId: customer.id }, update: {}, select: { id: true } });
    const email = customer.emails[0]?.email;
    const out = email
      ? await tx.outboundEmail.create({ data: { to: email, subject: `Via Vinilo · ${notice.subject}`, text: notice.text, kind: "ask-file", customerId: customer.id, fromAddress: a.from } })
      : null;
    const msg = await tx.message.create({
      data: { conversationId: conv.id, direction: "OUT", channel: reach.app ? "APP" : "MAIL", subject: notice.subject, body: notice.text, jobId: a.jobId, authorId: a.user.id, outboundEmailId: out?.id },
    });
    await tx.conversation.update({
      where: { id: conv.id },
      data: { lastMessageAt: msg.createdAt, lastMessagePreview: notice.text.replace(/\s+/g, " ").slice(0, PREVIEW_CHARS), ...(reach.app ? { customerUnread: { increment: 1 } } : {}) },
    });
  }
}
