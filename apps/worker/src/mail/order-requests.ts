import type { JobStatus, Prisma, PrismaClient, Sector } from "@prisma/client";
import { cancelBlockedFor, formatJobNumber } from "@viavinilo/contracts";
import { branchContacts, noticesOn } from "../bot/reply";
import type { ParsedMail } from "./parse";

/** Pasos en los que un archivo nuevo todavía se suma al pedido (D-094): antes de imprimir. */
export const FILE_OPEN_STATUSES: JobStatus[] = ["PENDING_SIGNUP", "RECEIVED", "FILE_ERROR", "QUOTED", "DEPOSIT_RECEIVED"];

/**
 * Número de pedido que nombra el mail (D-121), en el asunto o en el texto. Solo con el formato "VV-": los
 * avisos que mandamos lo llevan en el asunto, así que la respuesta a un aviso lo trae. "Pedido 20" no
 * cuenta: en un mail casi siempre es una cantidad ("pedido 20 remeras").
 */
export function mailJobNumber(mail: Pick<ParsedMail, "subject" | "text">): number | null {
  const m = /\bVV[\s-]*0*(\d{1,7})\b/i.exec(`${mail.subject ?? ""}\n${mail.text}`);
  return m ? Number(m[1]) : null;
}

const jobSelect = { id: true, number: true, status: true, sector: { select: { code: true } } } as const;

/** El pedido del cliente que nombra el mail o, si no nombra ninguno, el único en curso. */
export async function customerJobFor(prisma: PrismaClient, customerId: string, mail: Pick<ParsedMail, "subject" | "text">) {
  const number = mailJobNumber(mail);
  if (number !== null) return prisma.jobOrder.findFirst({ where: { number, customerId, deletedAt: null }, select: jobSelect });
  const active = await prisma.jobOrder.findMany({ where: { customerId, deletedAt: null, status: { notIn: ["DELIVERED", "CANCELLED"] } }, select: jobSelect, take: 2 });
  return active.length === 1 ? active[0]! : null;
}

/**
 * Respuesta en el mismo hilo del mail del cliente, desde la casilla del sector (D-051), escrita por el
 * sistema. Queda en la cola de mails y en Conversaciones.
 */
export async function replyInThread(
  prisma: PrismaClient,
  reply: { conversationId: string; customerId: string; sector: Sector; mail: ParsedMail; uid: number | null; text: string; kind: string },
  /** Otros cambios del hilo, con la hora de la respuesta (el "/reset" lee desde ahí, D-061). */
  conversationData: (at: Date) => Prisma.ConversationUpdateInput = () => ({}),
) {
  const { mail, sector } = reply;
  const subject = mail.subject ? (/^re:/i.test(mail.subject) ? mail.subject : `Re: ${mail.subject}`) : "Via Vinilo";
  await prisma.$transaction(async (tx) => {
    const out = await tx.outboundEmail.create({
      data: { to: mail.fromEmail!, subject, text: reply.text, kind: reply.kind, customerId: reply.customerId, fromAddress: sector.inboxEmail, inReplyToUid: reply.uid },
    });
    const at = new Date();
    await tx.message.create({
      data: { conversationId: reply.conversationId, direction: "OUT", channel: "MAIL", sectorId: sector.id, subject, body: reply.text, fromBot: true, outboundEmailId: out.id, createdAt: at },
    });
    await tx.conversation.update({ where: { id: reply.conversationId }, data: { lastMessageAt: at, lastMessagePreview: reply.text.slice(0, 140), ...conversationData(at) } });
  });
}

/**
 * D-121: el cliente pide por mail cancelar un pedido. No se cancela solo (lo hace una persona, que ya ve
 * el chat marcado), pero si se sabe qué pedido es se le contesta: que lo vemos o, si ya no se puede, por
 * qué y a quién recurrir (D-119). Solo con los avisos al cliente prendidos (D-060).
 */
export async function answerCancelRequest(prisma: PrismaClient, input: { conversationId: string; customerId: string; sector: Sector; mail: ParsedMail; uid: number | null }) {
  if (!input.mail.fromEmail || !(await noticesOn(prisma))) return;
  const job = await customerJobFor(prisma, input.customerId, input.mail);
  if (!job || job.status === "CANCELLED") return;
  const blocked = cancelBlockedFor(job.status, job.sector.code, await branchContacts(prisma));
  const label = formatJobNumber(job.number);
  const text = blocked ? `Sobre el ${label}: ${blocked.text}` : `Recibimos tu pedido para cancelar el ${label}. Lo vemos y te confirmamos por este mismo mail.`;
  await replyInThread(prisma, { ...input, text, kind: "cancel-request" });
}
