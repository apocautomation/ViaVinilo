import type { Prisma } from "@prisma/client";
import type { MessageAttachment } from "@viavinilo/contracts";

const PREVIEW_CHARS = 140;

/**
 * El equipo se entera en Conversaciones de lo que el cliente hizo con su pedido desde la app (cancelar,
 * volver a pedir, modificar): queda como un mensaje del cliente ligado al pedido, sin leer.
 */
export async function tellTeam(tx: Prisma.TransactionClient, msg: { customerId: string; jobId: string; body: string; attachments?: MessageAttachment[] }) {
  const { customerId } = msg;
  const conv = (await tx.conversation.findUnique({ where: { customerId }, select: { id: true } })) ?? (await tx.conversation.create({ data: { customerId }, select: { id: true } }));
  const created = await tx.message.create({
    data: { conversationId: conv.id, direction: "IN", channel: "APP", body: msg.body, jobId: msg.jobId, attachments: msg.attachments as Prisma.InputJsonValue | undefined },
  });
  await tx.conversation.update({
    where: { id: conv.id },
    data: { lastMessageAt: created.createdAt, lastMessagePreview: msg.body.replace(/\s+/g, " ").trim().slice(0, PREVIEW_CHARS), staffUnread: { increment: 1 } },
  });
}
