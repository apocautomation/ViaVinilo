import { Prisma, type JobStatus, type PrismaClient, type Sector } from "@prisma/client";
import {
  awaitsCorrectedFile,
  canAddFile,
  cancelBlockedFor,
  correctedFileNote,
  correctionTarget,
  formatJobNumber,
  JOB_STATUS_LABELS,
  LAST_ERROR_SELECT,
  measuresOf,
  ownText,
  replaceDamagedFiles,
  WRONG_MAILBOX,
} from "@viavinilo/contracts";
import { branchContacts, noticesOn } from "../bot/reply";
import type { ParsedMail } from "./parse";


/**
 * Número de pedido que nombra el mail (D-121), en el asunto o en el texto. Solo con el formato "VV-": los
 * avisos que mandamos lo llevan en el asunto, así que la respuesta a un aviso lo trae. "Pedido 20" no
 * cuenta: en un mail casi siempre es una cantidad ("pedido 20 remeras").
 */
export function mailJobNumber(mail: Pick<ParsedMail, "subject" | "text">): number | null {
  const m = /\bVV[\s-]*0*(\d{1,7})\b/i.exec(`${mail.subject ?? ""}\n${mail.text}`);
  return m ? Number(m[1]) : null;
}

const jobSelect = { id: true, number: true, status: true, onHold: true, sectorId: true, sector: { select: { code: true } }, events: LAST_ERROR_SELECT } as const;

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

/** D-180: a un mismo cliente no se le pregunta por la urgencia más de una vez en este rato. */
const URGENCY_OFFER_EVERY_MS = 12 * 60 * 60_000;

/**
 * D-180: dijo que lo necesita urgente sin pedir el servicio (+30%, D-148). No se marca urgente: se le
 * pregunta por el mismo hilo si lo quiere con ese costo. La respuesta la ve una persona en el chat, que
 * lo marca urgente si acepta. Nunca por WhatsApp (R-NOT-1).
 */
export async function offerUrgency(
  prisma: PrismaClient,
  input: { conversationId: string; customerId: string; sector: Sector; mail: ParsedMail; uid: number | null; jobId: string; now: Date },
) {
  if (!input.mail.fromEmail) return;
  const recent = await prisma.outboundEmail.count({
    where: { customerId: input.customerId, kind: URGENCY_OFFER_KIND, createdAt: { gt: new Date(input.now.getTime() - URGENCY_OFFER_EVERY_MS) } },
  });
  if (recent > 0) return;
  const job = await prisma.jobOrder.findUniqueOrThrow({ where: { id: input.jobId }, select: { number: true, customer: { select: { firstName: true } } } });
  await replyInThread(prisma, { ...input, text: urgencyOfferText(formatJobNumber(job.number), job.customer?.firstName ?? null), kind: URGENCY_OFFER_KIND });
}

export const URGENCY_OFFER_KIND = "urgency-offer";

export function urgencyOfferText(label: string, firstName: string | null): string {
  return [
    `Hola${firstName ? ` ${firstName}` : ""}. Vimos que el pedido ${label} lo necesitás con urgencia.`,
    "Tenemos un servicio de urgencia, que tiene un costo adicional del 30%. ¿Lo querés con ese servicio?",
    "Respondé este mail y te confirmamos. Si no, el pedido sigue en el orden normal.",
  ].join("\n\n");
}

/**
 * El pedido que ya existe al que va el archivo del mail, si hay uno (D-121, D-065):
 * - el que nombra ("VV-000123", como en la respuesta a un aviso), si todavía se le pueden sumar archivos.
 *   Si ya está en producción, ninguno: entra como pedido nuevo y `lateFile` es el motivo para una persona;
 * - si no nombra ninguno, el único pedido del cliente en "Archivo con error" en esta casilla (el corregido).
 * D-204: uno con «Casilla equivocada» no recibe el archivo que el cliente reenvía a la casilla correcta.
 * Si el mail pide cancelar ("cancelen el VV-000012, va este"), el archivo es otro pedido (D-111).
 */
export async function existingJobFor(prisma: PrismaClient, input: { customerId: string; familyIds: string[]; mail: ParsedMail; cancel: boolean }) {
  const named = !input.cancel && mailJobNumber(input.mail) !== null ? await customerJobFor(prisma, input.customerId, input.mail) : null;
  // D-204: le pedimos que lo mande a la casilla correcta y lo mandó: es un pedido nuevo de ese tablero.
  if (named?.status === "FILE_ERROR" && named.events[0]?.reason?.code === WRONG_MAILBOX && !input.familyIds.includes(named.sectorId)) return { target: null, lateFile: null };
  if (named) {
    if (canAddFile(named.status)) return { target: named, lateFile: null };
    return { target: null, lateFile: `Mandó por mail un archivo para el ${formatJobNumber(named.number)}, que está en «${JOB_STATUS_LABELS[named.status]}»` };
  }
  const errored = await prisma.jobOrder.findMany({
    // D-166: uno en espera (la tela del cliente) no espera un archivo corregido.
    where: { customerId: input.customerId, sectorId: { in: input.familyIds }, status: "FILE_ERROR", onHold: false, deletedAt: null },
    select: { id: true, status: true, onHold: true, requestedSpecs: true, description: true, measure: true, events: LAST_ERROR_SELECT },
    take: 2,
  });
  // D-171: con otra medida es otro pedido, no el archivo corregido.
  const only = correctionTarget(errored, measuresOf({ subject: input.mail.subject, body: ownText(input.mail.text) }, null));
  return { target: only && { id: only.id, status: only.status, onHold: only.onHold }, lateFile: null };
}

/** Choque con una clave única: otro proceso (o el mismo mail leído dos veces) ya lo guardó. */
export const isUniqueViolation = (err: unknown) => err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";

/**
 * Suma los archivos del mail a un pedido que ya existe. En "Archivo con error" es el corregido: vuelve a
 * "Archivo recibido" (D-065). Si no, como el clip del chat (D-094), no cambia de paso ni manda un aviso de
 * estado. Con un archivo nuevo, el control automático se hace otra vez. El mismo mail leído dos veces no
 * los suma de nuevo.
 */
export async function addFilesToJob(
  prisma: PrismaClient,
  job: { id: string; status: JobStatus; onHold: boolean },
  files: { filename: string; storageKey: string; size: number; mime: string; checksum: string }[],
): Promise<"RESENT" | "ADDED_TO_JOB" | "DUPLICATE"> {
  const wasError = awaitsCorrectedFile(job);
  try {
    await prisma.$transaction(async (tx) => {
      const replaced = wasError ? await replaceDamagedFiles(tx, job.id) : [];
      await tx.jobFile.createMany({ data: files.map((f) => ({ jobId: job.id, filename: f.filename, storageKey: f.storageKey, sizeBytes: BigInt(f.size), mime: f.mime, checksum: f.checksum })) });
      await tx.jobOrder.update({ where: { id: job.id }, data: { ...(wasError ? { status: "RECEIVED" } : {}), ...(wasError || job.status === "RECEIVED" ? { fileCheck: Prisma.DbNull } : {}) } });
      await tx.jobEvent.create({
        data: wasError
          ? { jobId: job.id, fromStatus: "FILE_ERROR", toStatus: "RECEIVED", note: correctedFileNote("por mail", replaced) }
          : { jobId: job.id, fromStatus: job.status, toStatus: job.status, note: `El cliente sumó un archivo por mail: ${files.map((f) => f.filename).join(", ")}`, notifiedCustomer: true },
      });
    });
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;
    return "DUPLICATE";
  }
  return wasError ? "RESENT" : "ADDED_TO_JOB";
}
