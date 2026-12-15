import { createHash } from "node:crypto";
import { Prisma, type MailIngestResult, type PrismaClient, type Sector } from "@prisma/client";
import type { FileStorage } from "../storage";
import { customerSearchText, detectPickupBranch, detectSubService, detectVariant, SECTOR_SHARED_INBOX, isResetCommand, RESET_REPLY, URGENT_SERVICE_LABEL } from "@viavinilo/contracts";
import { extractContact } from "./contact";
import { addInstructionToJob, addInstructionToRecentJobs, instructionBefore } from "./follow-up";
import { recordInboundMail } from "./conversation";
import { asksToCancel, asksUrgency, jobDescription, mentionsFile, mentionsUrgency } from "./intent";
import { addFilesToJob, addMailToJob, answerCancelRequest, existingJobFor, isUniqueViolation, offerUrgency, openMailJobFor, replyInThread } from "./order-requests";
import { parseMail, type ParsedMail } from "./parse";
import { decideMailUrgency, URGENCY_LOCK_ID } from "./urgency";

/** Avisos que dispara la ingesta. En producción manda mails por SMTP (invite.ts). */
export interface IngestNotifier {
  /** Mail a un remitente que todavía no es cliente activo: le dice que escriba por WhatsApp (D-014, D-038). */
  sendSignupInvite(input: { to: string; sector: Sector; subject: string | null }): Promise<void>;
}

export interface IngestDeps {
  prisma: PrismaClient;
  storage: FileStorage;
  notifier: IngestNotifier;
  /** Para tests. */
  now?: () => Date;
}

export interface IngestOutcome {
  result: MailIngestResult;
  messageId: string;
  jobId?: string;
  error?: string;
}

/** No se reenvía el mail de alta más de una vez por día al mismo remitente. */
const INVITE_COOLDOWN_MS = 24 * 60 * 60 * 1000;
/** Lo que se guarda del cuerpo del mail en la orden. */
const MAX_BODY_CHARS = 4000;

/**
 * Procesa un mail de la casilla de un sector (SPEC E1.1, D-014, I-14, I-15).
 * Es idempotente: el mismo mail procesado dos veces no crea dos órdenes.
 * Los errores del mail en sí quedan en el log como ERROR; solo se lanzan los de infraestructura
 * (base de datos caída), para que la lectura se reintente.
 */
export async function ingestMail(
  deps: IngestDeps,
  sector: Sector,
  raw: Buffer,
  meta: { uid?: number } = {},
): Promise<IngestOutcome> {
  let mail: ParsedMail;
  try {
    mail = await parseMail(raw);
  } catch (err) {
    const messageId = `<unparseable-${createHash("sha256").update(raw).digest("hex")}@viavinilo.local>`;
    const error = err instanceof Error ? err.message : String(err);
    await log(deps, sector, { messageId }, "ERROR", { error });
    return { result: "ERROR", messageId, error };
  }

  const outcome = await decide(deps, sector, mail, meta);
  await deps.prisma.mailboxState.upsert({
    where: { sectorId: sector.id },
    update: { lastMessageAt: (deps.now ?? (() => new Date()))() },
    create: { sectorId: sector.id, lastMessageAt: (deps.now ?? (() => new Date()))() },
  });
  return outcome;
}

/** Motivo con que queda marcado el hilo cuando el cliente pide cancelar por mail (D-111). */
export const CANCEL_REASON = "Pide por mail cancelar un pedido";
export const MISSING_FILE_REASON = "Habla de un archivo, pero el mail no trae ninguno: revisá si llegó por otro lado y, si no, pedile que lo reenvíe";
export const ADDED_FILE_REASON = "Sumó por mail un archivo a un pedido que ya existe: revisá si es un cambio o un comprobante";

async function decide(
  deps: IngestDeps,
  sector: Sector,
  received: ParsedMail,
  meta: { uid?: number },
): Promise<IngestOutcome> {
  const { prisma } = deps;
  const base = { messageId: received.messageId };
  // D-057: un reenvío desde una casilla nuestra es del cliente que escribió el mail original.
  const own = await isOwnMailbox(prisma, received.fromEmail);
  const original = own ? forwardedSender(received.text, await ownDomains(prisma)) : null;
  const mail: ParsedMail = original ? { ...received, fromEmail: original.email, fromName: original.name } : received;
  /** D-045: todo mail de una persona queda en su hilo de Conversaciones, cree o no una orden. */
  const toInbox = (customerId: string | null, jobId?: string) =>
    recordInboundMail(prisma, { sector, mail, customerId, jobId, uid: meta.uid, senderEmail: received.fromEmail });
  const knownCustomerId = async () => {
    if (!mail.fromEmail) return null;
    const c = await prisma.customerEmail.findUnique({ where: { email: mail.fromEmail }, select: { customer: { select: { id: true, deletedAt: true } } } });
    return c && !c.customer.deletedAt ? c.customer.id : null;
  };

  if (own && !original) {
    // Un mail del equipo sin el remitente original: queda en Conversaciones, sin crear cliente ni pedido.
    await toInbox(null);
    const error = "Mail de una casilla de Via Vinilo sin el remitente original: cargá el pedido a mano";
    await log(deps, sector, received, "ERROR", { error });
    return { ...base, result: "ERROR", error };
  }

  // D-061: "/reset" por mail borra la memoria del bot con ese cliente y se le responde en el mismo hilo.
  if (isResetCommand(mail.text) && mail.files.length === 0) {
    const customerId = await knownCustomerId();
    await toInbox(customerId);
    if (customerId && mail.fromEmail) {
      const conv = await prisma.conversation.findUnique({ where: { customerId }, select: { id: true } });
      if (conv) {
        await replyInThread(
          prisma,
          { conversationId: conv.id, customerId, sector, mail, uid: meta.uid ?? null, text: RESET_REPLY, kind: "bot-reset" },
          (at) => ({ botResetAt: at, needsHuman: false, needsHumanReason: null }),
        );
      }
    }
    await log(deps, sector, received, "COMMAND");
    return { ...base, result: "COMMAND" };
  }

  if (mail.isAutoReply) {
    await log(deps, sector, received, "SKIPPED_AUTO_REPLY");
    return { ...base, result: "SKIPPED_AUTO_REPLY" };
  }

  // D-092: el pedido puede quedar en un sub-servicio de esta casilla (Látex, Ecosolvente… en Gran
  // Formato; TPU en DTF). La familia es la casilla más esos tableros.
  const shared = (SECTOR_SHARED_INBOX as Record<string, string[] | undefined>)[sector.code] ?? [];
  const related = await prisma.sector.findMany({
    where: { active: true, id: { not: sector.id }, OR: [{ parentId: sector.id }, ...(shared.length ? [{ code: { in: shared } }] : [])] },
    select: { id: true, code: true, name: true },
  });
  const familyIds = [sector.id, ...related.map((r) => r.id)];

  const existing = await prisma.jobOrder.findFirst({
    // D-191: también si ese mail se juntó con otro pedido.
    where: { sectorId: { in: familyIds }, OR: [{ sourceMessageId: mail.messageId }, { requestedSpecs: { path: ["groupedMailIds"], array_contains: [mail.messageId] } }] },
    select: { id: true },
  });
  if (existing) {
    await log(deps, sector, received, "DUPLICATE", { jobId: existing.id });
    return { ...base, result: "DUPLICATE", jobId: existing.id };
  }

  // D-111: si el cliente pide cancelar un pedido, el hilo queda marcado para que lo vea una persona (como
  // cuando el bot deriva). Si además trae un archivo, el pedido se crea igual: muchas veces es "cancelen el
  // anterior, va este" y no se puede perder. Sin archivo, no crea nada.
  const cancel = asksToCancel(mail);
  const flagCancel = async (conversationId: string | null) => {
    if (cancel && conversationId) {
      await prisma.conversation.update({ where: { id: conversationId }, data: { needsHuman: true, needsHumanReason: CANCEL_REASON } });
    }
  };
  if (cancel && mail.files.length === 0 && mail.links.length === 0) {
    const customerId = await knownCustomerId();
    const conversationId = await toInbox(customerId);
    await flagCancel(conversationId);
    if (customerId && conversationId) await answerCancelRequest(prisma, { conversationId, customerId, sector, mail, uid: meta.uid ?? null });
    await log(deps, sector, received, "CANCEL_REQUEST");
    return { ...base, result: "CANCEL_REQUEST" };
  }

  if (mail.files.length === 0 && mail.links.length === 0) {
    // Sin archivo no se crea orden (I-15), pero el mail no se pierde: va a Conversaciones (D-045).
    const customerId = await knownCustomerId();
    // D-145: si es la indicación de los pedidos que mandó recién ("van en tela Jersey Set"), se les suma.
    const linked = customerId ? await addInstructionToRecentJobs(prisma, { customerId, familyIds, mail, at: (deps.now ?? (() => new Date()))() }) : [];
    const conversationId = await toInbox(customerId, linked[0]);
    // D-131: si dice que mandó o adjunta un archivo y no vino, el chat queda marcado "Pide asesor".
    if (conversationId && !linked.length && mentionsFile(mail)) {
      await prisma.conversation.update({ where: { id: conversationId }, data: { needsHuman: true, needsHumanReason: MISSING_FILE_REASON } });
    }
    await log(deps, sector, received, "SKIPPED_NO_FILES");
    return { ...base, result: "SKIPPED_NO_FILES" };
  }

  if (!mail.fromEmail) {
    const error = "El mail no tiene remitente";
    await log(deps, sector, received, "ERROR", { error });
    return { ...base, result: "ERROR", error };
  }

  // Cliente por email del remitente; si no existe se crea con alta pendiente (D-014).
  const contact = await prisma.customerEmail.findUnique({
    where: { email: mail.fromEmail },
    include: { customer: true },
  });
  let customer = contact?.customer.deletedAt ? null : (contact?.customer ?? null);

  if (customer?.status === "BLOCKED") {
    await toInbox(customer.id);
    await log(deps, sector, received, "REJECTED_BLOCKED");
    return { ...base, result: "REJECTED_BLOCKED" };
  }

  if (!customer) {
    // D-054: el alta queda pendiente, con los datos que el cliente escribió en el mail.
    const found = extractContact(mail.text, mail.fromName);
    const phoneFree = found.phone && !(await prisma.customerPhone.findUnique({ where: { phone: found.phone } }));
    try {
      customer = await prisma.customer.create({
        data: {
          status: "PENDING",
          firstName: found.firstName,
          lastName: found.lastName,
          searchText: customerSearchText(found),
          internalNotes: signupNotes(mail.fromName, found),
          emails: { create: { email: mail.fromEmail, isPrimary: true } },
          ...(phoneFree ? { phones: { create: { phone: found.phone!, isPrimary: true } } } : {}),
        },
      });
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      // Otro mail del mismo remitente lo creó al mismo tiempo.
      customer = (await prisma.customerEmail.findUniqueOrThrow({
        where: { email: mail.fromEmail },
        include: { customer: true },
      })).customer;
    }
  }

  if (customer.status === "PENDING" && !customer.firstName) customer = await fillPendingContact(prisma, customer.id, mail);

  // D-054: el alta pendiente es solo una formalidad: el pedido entra igual al tablero.
  const pendingSignup = customer.status === "PENDING";
  const status = "RECEIVED" as const;

  // Los archivos se guardan antes de crear la orden, con una clave estable por mail: si la orden
  // ya existe (reintento), solo se sobrescriben con el mismo contenido.
  const folder = `mail/${sector.code.toLowerCase()}/${createHash("sha256").update(mail.messageId).digest("hex").slice(0, 32)}`;
  const files = mail.files.map((f, i) => ({ ...f, storageKey: `${folder}/${i + 1}-${f.filename}` }));
  for (const f of files) await deps.storage.put(f.storageKey, f.content);

  // D-065: un mail de reenvío leído dos veces: sus archivos ya están en un pedido. No se repite.
  const already = files.length ? await prisma.jobFile.findUnique({ where: { storageKey: files[0]!.storageKey }, select: { jobId: true } }) : null;
  if (already) {
    await log(deps, sector, received, "DUPLICATE", { jobId: already.jobId });
    return { ...base, result: "DUPLICATE", jobId: already.jobId };
  }

  // D-121 y D-065: el archivo puede ser para un pedido que el cliente ya tiene.
  const { target: existingTarget, lateFile } = files.length ? await existingJobFor(prisma, { customerId: customer.id, familyIds, mail, cancel }) : { target: null, lateFile: null };
  if (existingTarget) {
    const added = await addFilesToJob(prisma, existingTarget, files);
    if (added !== "DUPLICATE") {
      const conversationId = await toInbox(customer.id, existingTarget.id);
      await flagCancel(conversationId);
      // D-121: puede ser un cambio o un comprobante de pago (respuesta al mail de "cotizado"): lo ve una persona.
      if (added === "ADDED_TO_JOB" && conversationId) {
        await prisma.conversation.update({ where: { id: conversationId }, data: { needsHuman: true, needsHumanReason: ADDED_FILE_REASON } });
      }
    }
    await log(deps, sector, received, added, { jobId: existingTarget.id, ...(added === "DUPLICATE" ? {} : { fileCount: files.length }) });
    return { ...base, result: added, jobId: existingTarget.id };
  }

  // D-092: si el mail nombra un solo sub-servicio de esta casilla, el pedido entra directo ahí.
  const subCode = related.length ? detectSubService(`${mail.subject}\n${mail.text}`, related.map((r) => r.code)) : null;
  const target = related.find((r) => r.code === subCode) ?? null;
  // D-095: si el mail nombra un material de ese tablero ("glitter", "SET"), queda cargado.
  const variants = await prisma.sectorVariant.findMany({ where: { sectorId: target?.id ?? sector.id, active: true }, select: { id: true, code: true, name: true } });
  const variantId = variants.length ? detectVariant(`${mail.subject}\n${mail.text}`, variants) : null;

  const now = (deps.now ?? (() => new Date()))();
  const wantsUrgency = asksUrgency(mail);

  // D-191: un mail por archivo es el mismo pedido mientras el taller no lo bajó. Si pide urgencia, cancelar
  // algo o manda un archivo para un pedido que ya está en producción, va aparte: tienen su propio camino.
  const open = wantsUrgency || cancel || lateFile ? null : await openMailJobFor(prisma, { customerId: customer.id, sectorId: target?.id ?? sector.id, variantId });
  const grouped = open ? await addMailToJob(prisma, open.id, mail, files, variantId) : null;
  if (open && grouped === "DUPLICATE") {
    await log(deps, sector, received, "DUPLICATE", { jobId: open.id });
    return { ...base, result: "DUPLICATE", jobId: open.id };
  }
  // Si el taller lo bajó justo ("MOVED"), el mail es otro pedido.
  const joined = open !== null && grouped === "ADDED_TO_JOB";
  let jobId = open?.id ?? "";
  let urgencyHandoff: string | null = null;
  if (!joined) {
    try {
      const created = await prisma.$transaction(async (tx) => {
        if (wantsUrgency) await tx.$executeRaw`SELECT pg_advisory_xact_lock(${URGENCY_LOCK_ID})`;
        const urgency = wantsUrgency ? await decideMailUrgency(tx, mail, target?.id ?? sector.id, now) : { urgent: false, handoffReason: null };
        const baseNote = pendingSignup ? "Ingreso por mail (cliente con alta pendiente de aprobación)" : "Ingreso por mail";
        const job = await tx.jobOrder.create({
          data: {
            customerId: customer.id,
            sectorId: target?.id ?? sector.id,
            variantId,
            status,
            source: "EMAIL",
            sourceMessageId: mail.messageId,
            // D-083: si el mail dice dónde retira, queda en el pedido; si no, lo define el asesor.
            pickupBranch: detectPickupBranch(`${mail.subject}\n${mail.text}`),
            // D-151: solo entra urgente si pide el servicio explícitamente, trae medidas, está en horario y hay cupo.
            urgent: urgency.urgent,
            // D-111: en una respuesta ("Re: PEDIDO CANCELADO") el asunto es del mail anterior. Si pide cancelar
            // otro pedido, se ve en la tarjeta.
            description: cancel ? `Pide cancelar un pedido · ${jobDescription(mail.subject, mail.text) ?? ""}`.trim() : jobDescription(mail.subject, mail.text),
            requestedSpecs: {
              subject: mail.subject,
              body: mail.text.slice(0, MAX_BODY_CHARS),
              measures: mail.measures as unknown as Prisma.InputJsonValue,
              ...(mail.copies ? { copies: mail.copies } : {}),
            },
            externalLinks: mail.links,
            files: {
              create: files.map((f) => ({
                filename: f.filename,
                storageKey: f.storageKey,
                sizeBytes: BigInt(f.size),
                mime: f.mime,
                checksum: f.checksum,
              })),
            },
            events: {
              create: {
                toStatus: status,
                note: urgency.urgent ? `${baseNote} · ${URGENT_SERVICE_LABEL}` : baseNote,
              },
            },
          },
          select: { id: true },
        });
        return { id: job.id, handoffReason: urgency.handoffReason };
      });
      jobId = created.id;
      urgencyHandoff = created.handoffReason;
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      const dup = await prisma.jobOrder.findFirstOrThrow({
        where: { sectorId: { in: familyIds }, sourceMessageId: mail.messageId },
        select: { id: true },
      });
      await log(deps, sector, received, "DUPLICATE", { jobId: dup.id });
      return { ...base, result: "DUPLICATE", jobId: dup.id };
    }
  }

  // D-145: si un rato antes mandó la indicación en otro mail sin archivo, se le suma a este pedido.
  const instruction = await instructionBefore(prisma, { customerId: customer.id, familyIds, at: mail.sentAt ?? now });
  if (instruction) await addInstructionToJob(prisma, jobId, instruction);

  const result: MailIngestResult = joined ? "ADDED_TO_JOB" : pendingSignup ? "PENDING_SIGNUP" : "CREATED";
  const conversationId = await toInbox(customer.id, jobId);
  // Esa indicación había quedado como "Pide asesor" porque hablaba de archivos que no venían: ya llegaron.
  if (instruction && conversationId) {
    await prisma.conversation.updateMany({ where: { id: conversationId, needsHumanReason: MISSING_FILE_REASON }, data: { needsHuman: false, needsHumanReason: null } });
  }
  await flagCancel(conversationId);
  if (lateFile && conversationId) await prisma.conversation.update({ where: { id: conversationId }, data: { needsHuman: true, needsHumanReason: lateFile } });
  if (urgencyHandoff && conversationId && !cancel && !lateFile) {
    await prisma.conversation.update({ where: { id: conversationId }, data: { needsHuman: true, needsHumanReason: urgencyHandoff } });
  }
  // D-180: dice "urgente" sin pedir el servicio: se le pregunta si lo quiere con el 30%.
  if (!wantsUrgency && !cancel && conversationId && mentionsUrgency(mail)) {
    await offerUrgency(prisma, { conversationId, customerId: customer.id, sector, mail, uid: meta.uid ?? null, jobId, now });
  }
  await log(deps, sector, received, result, { jobId, fileCount: files.length });

  if (pendingSignup) await maybeInvite(deps, sector, customer.id, mail);

  return { ...base, result, jobId };
}

/**
 * D-054: un alta pendiente que todavía no tiene nombre lo toma del próximo mail que lo traiga.
 * Nunca pisa lo que ya cargó un asesor. También se usa para completar las altas viejas.
 */
export async function fillPendingContact(prisma: PrismaClient, customerId: string, mail: Pick<ParsedMail, "text" | "fromName">) {
  const found = extractContact(mail.text, mail.fromName);
  const current = await prisma.customer.findUniqueOrThrow({ where: { id: customerId }, include: { phones: true } });
  if (current.status !== "PENDING" || current.firstName || !found.firstName) return current;
  const phoneFree =
    found.phone && current.phones.length === 0 && !(await prisma.customerPhone.findUnique({ where: { phone: found.phone } }));
  const extra = signupNotes(null, found);
  return prisma.customer.update({
    where: { id: customerId },
    data: {
      firstName: found.firstName,
      lastName: current.lastName ?? found.lastName,
      searchText: customerSearchText({ firstName: found.firstName, lastName: current.lastName ?? found.lastName }),
      ...(extra ? { internalNotes: [current.internalNotes, extra].filter(Boolean).join("\n") } : {}),
      ...(phoneFree ? { phones: { create: { phone: found.phone!, isPrimary: true } } } : {}),
    },
  });
}

/** Dominios de las casillas de los sectores (ej. "viavinilo.com"). */
async function ownDomains(prisma: PrismaClient): Promise<Set<string>> {
  const sectors = await prisma.sector.findMany({ select: { inboxEmail: true } });
  return new Set(sectors.map((x) => x.inboxEmail?.split("@")[1]?.toLowerCase()).filter((d): d is string => Boolean(d)));
}

async function isOwnMailbox(prisma: PrismaClient, email: string | null): Promise<boolean> {
  const domain = email?.split("@")[1]?.toLowerCase();
  return Boolean(domain && (await ownDomains(prisma)).has(domain));
}

/**
 * D-057: en un reenvío ("RV:", "Fwd:") el remitente original está en el encabezado citado
 * ("De: Lucía Pérez <lucia@gmail.com>"). Se toma el primero que no sea una casilla nuestra.
 */
export function forwardedSender(text: string, own: Set<string>): { email: string; name: string | null } | null {
  for (const m of text.matchAll(/^[\s>*]*(?:De|From)\s*:\s*(.+)$/gim)) {
    const value = m[1]!.trim();
    const email = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/.exec(value)?.[0]?.toLowerCase();
    if (!email || own.has(email.split("@")[1]!)) continue;
    const name = value.replace(/<[^>]*>/, "").replace(email, "").replace(/["'[\]()]/g, "").trim();
    return { email, name: name || null };
  }
  return null;
}

function signupNotes(fromName: string | null, c: ReturnType<typeof extractContact>): string | null {
  const lines = [
    fromName ? `Nombre en el mail: ${fromName}` : null,
    c.claimedCustomerNumber ? `Dice ser el cliente N.º ${c.claimedCustomerNumber}` : null,
    c.pickup ? `Retira en: ${c.pickup}` : null,
  ].filter(Boolean);
  return lines.length ? lines.join("\n") : null;
}

async function maybeInvite(deps: IngestDeps, sector: Sector, customerId: string, mail: ParsedMail) {
  const now = (deps.now ?? (() => new Date()))();
  // Se reserva el envío con un update condicional: dos mails seguidos no mandan dos invitaciones.
  const { count } = await deps.prisma.customer.updateMany({
    where: {
      id: customerId,
      OR: [{ signupInviteSentAt: null }, { signupInviteSentAt: { lt: new Date(now.getTime() - INVITE_COOLDOWN_MS) } }],
    },
    data: { signupInviteSentAt: now },
  });
  if (count === 0 || !mail.fromEmail) return;
  try {
    await deps.notifier.sendSignupInvite({ to: mail.fromEmail, sector, subject: mail.subject });
  } catch (err) {
    // Si el envío falla se libera la reserva para reintentar con el próximo mail.
    await deps.prisma.customer.update({ where: { id: customerId }, data: { signupInviteSentAt: null } });
    console.error(`[mail] no se pudo enviar el mail de alta a ${mail.fromEmail}`, err);
  }
}

async function log(
  deps: IngestDeps,
  sector: Sector,
  mail: Partial<Pick<ParsedMail, "messageId" | "fromEmail" | "subject" | "sentAt">> & { messageId: string },
  result: MailIngestResult,
  extra: { jobId?: string; fileCount?: number; error?: string } = {},
) {
  await deps.prisma.mailIngestLog.create({
    data: {
      sectorId: sector.id,
      messageId: mail.messageId,
      fromEmail: mail.fromEmail ?? null,
      subject: mail.subject?.slice(0, 500) ?? null,
      sentAt: mail.sentAt ?? null,
      result,
      jobId: extra.jobId,
      fileCount: extra.fileCount ?? 0,
      error: extra.error?.slice(0, 2000),
    },
  });
}
