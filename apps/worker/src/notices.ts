import { Prisma, type PrismaClient } from "@prisma/client";
import {
  earliestFileCheckNotice,
  FILE_CHECK_NOTICES_KEY,
  fileCheckNoticeKind,
  fileErrorState,
  fileCheckNoticeText,
  markedErrorNoticeText,
  NOTICE_STATUSES,
  noticeText,
  noticeChannels,
  notificationPrefsSchema,
  receivedNoticeText,
  WRONG_MAILBOX,
  type NoticeJobRef,
  parseFileCheckNoticesSetting,
  type FileCheckNoticesSetting,
  type NoticeStatus,
} from "@viavinilo/contracts";
import { NOTICES_SETTING_KEY } from "./bot/reply";

/**
 * Avisos automáticos al cliente: por el chat de la app y por mail, nunca por WhatsApp (R-NOT-1).
 * - De estado (D-060): "Archivo recibido", "Archivo con error", "Cotizado", "Listo". Arrancan apagados;
 *   se prenden desde el ERP y solo avisan los cambios que pasan desde ese momento.
 * - Del control del archivo (D-141): al llegar un archivo, según lo que dio el control (bien, revisar o
 *   con un problema). Cada uno se prende solo y reemplaza el aviso de "Archivo recibido".
 * - Del taller (D-172): alguien pasa el pedido a "Archivo con error"; le llega el motivo. Se prende solo,
 *   aunque los avisos de estado estén apagados, y reemplaza el de estado.
 * Este es el único lugar que decide qué se le dice al cliente por cada evento: así nunca salen dos
 * mensajes por lo mismo.
 */

const PREVIEW_CHARS = 140;
/** Si el control del archivo no termina, "Archivo recibido" no espera más que esto (D-141). */
const WAIT_FOR_FILE_CHECK_MS = 15 * 60_000;

/** Por dónde va un aviso. Los de estado van por los dos; los del control, por donde se eligió (D-146). */
type Channels = { app: boolean; mail: boolean };
const BOTH: Channels = { app: true, mail: true };

/**
 * Manda un aviso al cliente por el chat de la app y, si los quiere, por mail. Siempre queda en su chat,
 * así el equipo lo ve; si no va por la app, queda como mail y no le llega push ni suma un no leído.
 */
export async function deliverNotice(
  tx: Prisma.TransactionClient,
  customer: { id: string; notificationPrefs: Prisma.JsonValue; emails: { email: string }[] },
  notice: { subject: string; text: string; jobId: string; kind: string },
  channels: Channels = BOTH,
) {
  const prefs = notificationPrefsSchema.safeParse(customer.notificationPrefs);
  const wantsEmail = channels.mail && (prefs.success ? prefs.data.email : true);
  const email = customer.emails[0]?.email;
  const conv =
    (await tx.conversation.findUnique({ where: { customerId: customer.id }, select: { id: true } })) ??
    (await tx.conversation.create({ data: { customerId: customer.id }, select: { id: true } }));
  const msg = await tx.message.create({
    data: { conversationId: conv.id, direction: "OUT", channel: channels.app ? "APP" : "MAIL", subject: "Aviso automático", body: notice.text, jobId: notice.jobId },
  });
  await tx.conversation.update({
    where: { id: conv.id },
    data: { lastMessageAt: msg.createdAt, lastMessagePreview: notice.text.replace(/\s+/g, " ").slice(0, PREVIEW_CHARS), ...(channels.app ? { customerUnread: { increment: 1 } } : {}) },
  });
  if (email && wantsEmail) {
    await tx.outboundEmail.create({ data: { to: email, subject: `Via Vinilo · ${notice.subject}`, text: notice.text, kind: notice.kind, customerId: customer.id } });
  }
}

async function noticesSince(prisma: PrismaClient): Promise<Date | null> {
  const row = await prisma.appSetting.findUnique({ where: { key: NOTICES_SETTING_KEY } });
  const v = row?.value as { enabled?: unknown; since?: unknown } | null;
  if (v?.enabled !== true) return null;
  return typeof v.since === "string" ? new Date(v.since) : (row?.updatedAt ?? new Date());
}

/**
 * D-141: el archivo ya se controló y, si vino por link, ya se bajó (o se sabe por qué no). Mientras tanto
 * "Archivo recibido" espera, así el mensaje habla del archivo real.
 */
const FILE_READY: Prisma.JobOrderWhereInput = {
  fileCheck: { not: Prisma.DbNull },
  OR: [{ externalLinks: { isEmpty: true } }, { files: { some: { deletedAt: null } } }, { linksNote: { not: null } }],
};

const eventInclude = {
  reason: { select: { code: true, label: true, onHold: true } },
  job: {
    include: {
      sector: { select: { code: true, name: true } },
      customer: { include: { emails: { orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }], take: 1 } } },
    },
  },
} satisfies Prisma.JobEventInclude;
type NoticeEvent = Prisma.JobEventGetPayload<{ include: typeof eventInclude }>;

/** Lo que se le dice al cliente por un evento. Los de "Archivo recibido" se pueden juntar (D-145). */
interface NoticePlan {
  kind: "status-notice" | "file-check-notice";
  /** Clave para juntarlo con los de otros pedidos del mismo cliente que dicen lo mismo; null: va solo. */
  groupKey: string | null;
  job: NoticeJobRef;
  render: (jobs: NoticeJobRef[]) => { subject: string; text: string };
  /** El pedido pasó solo a "Archivo con error" y este mensaje ya lo dice: ese aviso no se manda. */
  coversAutoError: boolean;
  channels: Channels;
}

/** Qué se le dice al cliente por este evento, o nada. */
function noticeFor(ev: NoticeEvent, statusSince: Date | null, fileCheck: FileCheckNoticesSetting): NoticePlan | null {
  const job = ev.job;
  const firstName = job.customer?.firstName ?? null;
  // D-166: si salió de una espera (la tela del cliente), el cliente no mandó un archivo corregido.
  const resent = ev.fromStatus === "FILE_ERROR" && !job.onHold;
  const check = job.fileCheck as { verdict?: string; detail?: string; reasonCode?: string } | null;
  if (ev.toStatus === "RECEIVED" && check?.verdict) {
    // "Con un problema" solo si el pedido pasó a "Archivo con error": si no, el taller lo revisa.
    const autoError = check.verdict === "error" && job.status === "FILE_ERROR";
    const kind = autoError ? "error" : fileCheckNoticeKind(check.verdict) === "ok" ? "ok" : "review";
    const since = fileCheck[kind];
    if (since && ev.createdAt >= new Date(since)) {
      return {
        kind: "file-check-notice",
        // El problema de cada archivo es distinto: "con un problema" va siempre solo.
        groupKey: kind === "error" ? null : `file-check:${kind}:${resent}`,
        job,
        render: (jobs) => fileCheckNoticeText(kind, jobs, { firstName, detail: check.detail, resent, wrongMailbox: check.reasonCode === WRONG_MAILBOX }),
        coversAutoError: autoError,
        channels: noticeChannels(fileCheck.channels[kind]),
      };
    }
  }
  const marked = markedErrorNotice(ev, fileCheck);
  if (marked) return marked;
  if (!statusSince || ev.createdAt < statusSince || !(NOTICE_STATUSES as readonly string[]).includes(ev.toStatus)) return null;
  if (ev.toStatus === "RECEIVED") {
    return { kind: "status-notice", groupKey: `received:${resent}`, job, render: (jobs) => receivedNoticeText(jobs, { firstName, resent }), coversAutoError: false, channels: BOTH };
  }
  const text = noticeText(
    ev.toStatus as NoticeStatus,
    {
      number: job.number,
      description: job.description,
      sector: job.sector,
      quotedAmount: job.quotedAmount?.toString() ?? null,
      depositRequired: job.depositRequired,
      depositAmount: job.depositAmount?.toString() ?? null,
      pickupBranch: job.pickupBranch,
    },
    { firstName, fileError: fileErrorState({ status: ev.toStatus, onHold: ev.reason?.onHold ?? false, lastError: ev }), resent },
  );
  return { kind: "status-notice", groupKey: null, job, render: () => text, coversAutoError: false, channels: BOTH };
}

/**
 * D-172: una persona del taller pasó el pedido a "Archivo con error". El paso automático no: ese lo
 * cuenta el mensaje del control del archivo.
 */
function markedErrorNotice(ev: NoticeEvent, fileCheck: FileCheckNoticesSetting): NoticePlan | null {
  const since = fileCheck.marked;
  if (ev.toStatus !== "FILE_ERROR" || !ev.userId || !since || ev.createdAt < new Date(since)) return null;
  const job = ev.job;
  const status = { status: ev.toStatus, onHold: ev.reason?.onHold ?? false, lastError: ev };
  return {
    kind: "file-check-notice",
    groupKey: null,
    job,
    render: () => markedErrorNoticeText(job, { firstName: job.customer?.firstName ?? null, fileError: fileErrorState(status) }),
    coversAutoError: false,
    channels: noticeChannels(fileCheck.channels.marked),
  };
}

/** El paso automático a "Archivo con error" de estos pedidos ya lo cuenta el mensaje del control: no avisa aparte. */
async function markAutoErrorsNotified(db: Prisma.TransactionClient | PrismaClient, jobIds: string[]) {
  if (!jobIds.length) return;
  await db.jobEvent.updateMany({ where: { jobId: { in: jobIds }, toStatus: "FILE_ERROR", notifiedCustomer: false }, data: { notifiedCustomer: true } });
}

/**
 * D-145: "Archivo recibido" espera a que el cliente deje de mandar pedidos (ningún pedido suyo recibido en
 * los últimos minutos), así varios pedidos seguidos van en un solo mensaje. Nunca más que el tope.
 */
const QUIET_MS = 2 * 60_000;

export async function processNotices(prisma: PrismaClient, opts: { limit?: number; quietMs?: number } = {}): Promise<{ sent: number }> {
  const statusSince = await noticesSince(prisma);
  const fileCheck = parseFileCheckNoticesSetting((await prisma.appSetting.findUnique({ where: { key: FILE_CHECK_NOTICES_KEY } }))?.value);
  const fileCheckSince = earliestFileCheckNotice(fileCheck);
  const scopes: Prisma.JobEventWhereInput[] = [
    ...(statusSince ? [{ createdAt: { gte: statusSince }, toStatus: { in: [...NOTICE_STATUSES] } }] : []),
    ...(fileCheckSince ? [{ createdAt: { gte: fileCheckSince }, toStatus: "RECEIVED" as const }] : []),
    ...(fileCheck.marked ? [{ createdAt: { gte: new Date(fileCheck.marked) }, toStatus: "FILE_ERROR" as const, userId: { not: null } }] : []),
  ];
  if (!scopes.length) return { sent: 0 };
  const now = Date.now();
  const giveUp: Prisma.JobEventWhereInput = { createdAt: { lt: new Date(now - WAIT_FOR_FILE_CHECK_MS) } };
  const notReceived: Prisma.JobEventWhereInput = { toStatus: { not: "RECEIVED" } };
  const quietSince = new Date(now - (opts.quietMs ?? QUIET_MS));
  const waits: Prisma.JobEventWhereInput[] = [
    // D-145: que el cliente haya dejado de mandar pedidos.
    { OR: [notReceived, { job: { customer: { jobs: { none: { events: { some: { toStatus: "RECEIVED", createdAt: { gt: quietSince } } } } } } } }, giveUp] },
    // D-141: con algún mensaje del control prendido, que el archivo esté controlado.
    ...(fileCheckSince ? [{ OR: [notReceived, { job: FILE_READY }, giveUp] }] : []),
  ];
  const events = await prisma.jobEvent.findMany({
    where: { notifiedCustomer: false, OR: scopes, AND: waits },
    orderBy: { createdAt: "asc" },
    take: opts.limit ?? 50,
    include: eventInclude,
  });

  // Se agrupan por cliente y por lo que dicen: un mensaje por grupo.
  const groups = new Map<string, { customer: NonNullable<NoticeEvent["job"]["customer"]>; plans: NoticePlan[]; jobIds: string[] }>();
  /** Pedidos cuyo paso automático a "Archivo con error" ya lo cuenta el mensaje del control. */
  const coveredErrors = new Set<string>();
  for (const ev of events) {
    // Se marca primero: si dos workers lo leen a la vez, avisa uno solo.
    const { count } = await prisma.jobEvent.updateMany({ where: { id: ev.id, notifiedCustomer: false }, data: { notifiedCustomer: true } });
    if (count === 0) continue;
    const customer = ev.job.customer;
    // D-088: un pedido eliminado no avisa nada.
    if (ev.job.deletedAt) continue;
    if (!customer || customer.deletedAt || customer.status === "BLOCKED") continue;
    if (ev.toStatus === "FILE_ERROR" && coveredErrors.has(ev.jobId)) continue;
    const found = noticeFor(ev, statusSince, fileCheck);
    if (!found) continue;
    if (found.coversAutoError) coveredErrors.add(ev.jobId);
    // D-147: el mensaje del control "por la app" solo llega a quien tiene la app; si no le llega por ningún
    // lado, no se escribe nada. Los avisos de estado no cambian.
    const withoutApp = found.kind === "file-check-notice" && customer.appPasswordSetAt === null;
    const plan = withoutApp ? { ...found, channels: { app: false, mail: found.channels.mail } } : found;
    if (!plan.channels.app && !plan.channels.mail) {
      if (plan.coversAutoError) await markAutoErrorsNotified(prisma, [ev.jobId]);
      continue;
    }
    const key = plan.groupKey ? `${customer.id}|${plan.kind}|${plan.groupKey}` : `event|${ev.id}`;
    const group = groups.get(key) ?? { customer, plans: [], jobIds: [] };
    if (!group.jobIds.includes(ev.jobId)) {
      group.plans.push(plan);
      group.jobIds.push(ev.jobId);
    }
    groups.set(key, group);
  }

  let sent = 0;
  for (const { customer, plans, jobIds } of groups.values()) {
    const first = plans[0]!;
    const { subject, text } = first.render(plans.map((p) => p.job));
    await prisma.$transaction(async (tx) => {
      await markAutoErrorsNotified(tx, jobIds.filter((_, i) => plans[i]!.coversAutoError));
      await deliverNotice(tx, customer, { subject, text, jobId: jobIds[0]!, kind: first.kind }, first.channels);
    });
    sent++;
  }
  return { sent };
}
