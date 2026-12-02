import { Prisma, type PrismaClient } from "@prisma/client";
import {
  earliestFileCheckNotice,
  FILE_CHECK_NOTICES_KEY,
  fileCheckNoticeKind,
  fileCheckNoticeText,
  NOTICE_STATUSES,
  noticeText,
  notificationPrefsSchema,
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
 * Este es el único lugar que decide qué se le dice al cliente por cada evento: así nunca salen dos
 * mensajes por lo mismo.
 */

const PREVIEW_CHARS = 140;
/** Si el control del archivo no termina, "Archivo recibido" no espera más que esto (D-141). */
const WAIT_FOR_FILE_CHECK_MS = 15 * 60_000;

/**
 * Manda un aviso al cliente por el chat de la app y, si los quiere, por mail.
 */
export async function deliverNotice(
  tx: Prisma.TransactionClient,
  customer: { id: string; notificationPrefs: Prisma.JsonValue; emails: { email: string }[] },
  notice: { subject: string; text: string; jobId: string; kind: string },
) {
  const prefs = notificationPrefsSchema.safeParse(customer.notificationPrefs);
  const wantsEmail = prefs.success ? prefs.data.email : true;
  const email = customer.emails[0]?.email;
  const conv =
    (await tx.conversation.findUnique({ where: { customerId: customer.id }, select: { id: true } })) ??
    (await tx.conversation.create({ data: { customerId: customer.id }, select: { id: true } }));
  const msg = await tx.message.create({
    data: { conversationId: conv.id, direction: "OUT", channel: "APP", subject: "Aviso automático", body: notice.text, jobId: notice.jobId },
  });
  await tx.conversation.update({
    where: { id: conv.id },
    data: { lastMessageAt: msg.createdAt, lastMessagePreview: notice.text.replace(/\s+/g, " ").slice(0, PREVIEW_CHARS), customerUnread: { increment: 1 } },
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
  reason: { select: { label: true } },
  job: {
    include: {
      sector: { select: { code: true, name: true } },
      customer: { include: { emails: { orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }], take: 1 } } },
    },
  },
} satisfies Prisma.JobEventInclude;
type NoticeEvent = Prisma.JobEventGetPayload<{ include: typeof eventInclude }>;

interface Notice {
  subject: string;
  text: string;
  kind: "status-notice" | "file-check-notice";
  /** El pedido pasó solo a "Archivo con error" y este mensaje ya lo dice: ese aviso no se manda. */
  coversAutoError: boolean;
}

/** Qué se le dice al cliente por este evento, o nada. */
function noticeFor(ev: NoticeEvent, statusSince: Date | null, fileCheck: FileCheckNoticesSetting): Notice | null {
  const job = ev.job;
  const firstName = job.customer?.firstName ?? null;
  const resent = ev.fromStatus === "FILE_ERROR";
  const check = job.fileCheck as { verdict?: string; detail?: string } | null;
  if (ev.toStatus === "RECEIVED" && check?.verdict) {
    // "Con un problema" solo si el pedido pasó a "Archivo con error": si no, el taller lo revisa.
    const autoError = check.verdict === "error" && job.status === "FILE_ERROR";
    const kind = autoError ? "error" : fileCheckNoticeKind(check.verdict) === "ok" ? "ok" : "review";
    const since = fileCheck[kind];
    if (since && ev.createdAt >= new Date(since)) {
      return { ...fileCheckNoticeText(kind, job, { firstName, detail: check.detail, resent }), kind: "file-check-notice", coversAutoError: autoError };
    }
  }
  if (!statusSince || ev.createdAt < statusSince || !(NOTICE_STATUSES as readonly string[]).includes(ev.toStatus)) return null;
  const reason = [ev.reason?.label, ev.note?.replace(/^Control automático: /, "")].filter(Boolean).join(". ") || null;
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
    { firstName, reason, resent },
  );
  return { ...text, kind: "status-notice", coversAutoError: false };
}

export async function processNotices(prisma: PrismaClient, opts: { limit?: number } = {}): Promise<{ sent: number }> {
  const statusSince = await noticesSince(prisma);
  const fileCheck = parseFileCheckNoticesSetting((await prisma.appSetting.findUnique({ where: { key: FILE_CHECK_NOTICES_KEY } }))?.value);
  const fileCheckSince = earliestFileCheckNotice(fileCheck);
  const scopes: Prisma.JobEventWhereInput[] = [
    ...(statusSince ? [{ createdAt: { gte: statusSince }, toStatus: { in: [...NOTICE_STATUSES] } }] : []),
    ...(fileCheckSince ? [{ createdAt: { gte: fileCheckSince }, toStatus: "RECEIVED" as const }] : []),
  ];
  if (!scopes.length) return { sent: 0 };
  // D-141: con algún mensaje del control prendido, "Archivo recibido" espera a que el archivo esté controlado.
  const waitForCheck: Prisma.JobEventWhereInput[] = fileCheckSince
    ? [{ OR: [{ toStatus: { not: "RECEIVED" } }, { job: FILE_READY }, { createdAt: { lt: new Date(Date.now() - WAIT_FOR_FILE_CHECK_MS) } }] }]
    : [];
  const events = await prisma.jobEvent.findMany({
    where: { notifiedCustomer: false, OR: scopes, AND: waitForCheck },
    orderBy: { createdAt: "asc" },
    take: opts.limit ?? 20,
    include: eventInclude,
  });

  let sent = 0;
  for (const ev of events) {
    // Se marca primero: si dos workers lo leen a la vez, avisa uno solo.
    const { count } = await prisma.jobEvent.updateMany({ where: { id: ev.id, notifiedCustomer: false }, data: { notifiedCustomer: true } });
    if (count === 0) continue;
    const customer = ev.job.customer;
    // D-088: un pedido eliminado no avisa nada.
    if (ev.job.deletedAt) continue;
    if (!customer || customer.deletedAt || customer.status === "BLOCKED") continue;
    const notice = noticeFor(ev, statusSince, fileCheck);
    if (!notice) continue;
    await prisma.$transaction(async (tx) => {
      if (notice.coversAutoError) {
        await tx.jobEvent.updateMany({ where: { jobId: ev.jobId, toStatus: "FILE_ERROR", notifiedCustomer: false }, data: { notifiedCustomer: true } });
      }
      await deliverNotice(tx, customer, { subject: notice.subject, text: notice.text, jobId: ev.jobId, kind: notice.kind });
    });
    sent++;
  }
  return { sent };
}
