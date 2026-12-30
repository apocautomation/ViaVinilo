import type { PrismaClient } from "@prisma/client";
import { BRANCH_CONTACTS_SETTING_KEY, branchContactsSchema, cancelBlockedFor, customerStatus, isBeforeQuote, DEFAULT_BRANCH_CONTACTS, fileErrorState, formatJobNumber, isCustomerEditable, parseSetting, JOB_STATUS_LABELS, SECTOR_CODES, type FileErrorState, type UrgencyAvailability } from "@viavinilo/contracts";
import { readUrgencyAvailability } from "../mail/urgency";
import { cancelAnswer, editAnswer } from "./order-actions";
import { ASK_MATERIAL, asksAboutFile, asksAboutOrders, boardFor, fixedFlow, isQuestion, isThanks, jobNumberIn, serviceFor, toolFor, type ExtraBoard } from "./flows";
import { CHANGE_ORDER_REASON, fixedHandoff, handoffReply } from "./handoff";
import type { BotAnswer, ChatTurn, Llm } from "./llm";
import { buildAgentPrompt, type BotJob } from "./prompt";
import { buildToolKit } from "./tools";
import { dropFiller, dropNoticePromises, dropSentencesWith, ensureMapLinks, fixMailboxes, plainText, stripToolText } from "./guard";
import { toVoseo } from "./voseo";

/** El estado de error del pedido en los dos campos que lee el bot (D-092, D-166). */
const botFileError = (state: FileErrorState | null): Pick<BotJob, "fileIssue" | "wrongMailbox" | "onHold"> => ({
  fileIssue: state?.kind === "file" ? (state.detail?.slice(0, 260) ?? null) : null,
  wrongMailbox: state?.kind === "file" && state.wrongMailbox === true,
  onHold: state?.kind === "hold" ? state.reason : null,
});

const HISTORY = 12;

/** Avisos automáticos de estado al cliente (D-060). Sin fila = apagados. */
export const NOTICES_SETTING_KEY = "customer-notices";
export async function noticesOn(prisma: PrismaClient): Promise<boolean> {
  const row = await prisma.appSetting.findUnique({ where: { key: NOTICES_SETTING_KEY } });
  return (row?.value as { enabled?: unknown } | null)?.enabled === true;
}
/** WhatsApp y teléfono de cada sucursal, de Configuración (D-119). */
export async function branchContacts(prisma: PrismaClient) {
  const row = await prisma.appSetting.findUnique({ where: { key: BRANCH_CONTACTS_SETTING_KEY } });
  return parseSetting(row?.value, branchContactsSchema, DEFAULT_BRANCH_CONTACTS);
}

const PREVIEW_CHARS = 140;
const preview = (t: string) => t.replace(/\s+/g, " ").trim().slice(0, PREVIEW_CHARS);

/**
 * Cómo decide el bot la respuesta a un mensaje (D-060, D-061, D-097). La usan el worker y la prueba de
 * punta a punta (bot-dry-run), para que lo probado sea exactamente lo que corre.
 * 1. Pedir cancelar o modificar un pedido identificado: respuesta fija según su estado (D-119). Derivación fija a un
 *    asesor (cancelar sin saber cuál, reclamos, precios, comprobantes, pedir una persona).
 * 2. La IA local responde y pide los datos con herramientas (pedidos, servicios, sucursales, pagos),
 *    como el agente de Trip. Controles sobre lo que escribe: vos, casillas, promesas de aviso, repetir.
 * 3. Respaldo fijo: si la IA falla, o contesta sobre un pedido o un archivo sin haberlo consultado,
 *    va la respuesta armada con los datos del sistema (los flujos fijos de D-060).
 */
export async function decideAnswer(input: {
  text: string;
  firstName: string | null;
  alreadyTalking: boolean;
  noticesOn: boolean;
  jobs: BotJob[];
  boards?: ExtraBoard[];
  turns: ChatTurn[];
  llm: Llm;
  now: Date;
  urgency?: UrgencyAvailability;
}): Promise<BotAnswer & { source: "handoff" | "flow" | "ai"; tools?: string[] }> {
  // Reclamos, comprobantes, precios o pedir una persona van primero a un asesor ("ya cancelé el saldo,
  // te mando el comprobante" no es pedir cancelar). Después, cancelar o cambiar un pedido identificado.
  const fixed = fixedHandoff(input.text);
  if (fixed && fixed !== CHANGE_ORDER_REASON) return { reply: handoffReply(input.now), handoff: true, reason: fixed, source: "handoff" };
  const orderAction = cancelAnswer(input.text, input.jobs) ?? editAnswer(input.text, input.jobs);
  if (orderAction) return { reply: orderAction, handoff: false, reason: null, source: "flow" };
  if (fixed) return { reply: handoffReply(input.now), handoff: true, reason: fixed, source: "handoff" };
  const ctx = {
    firstName: input.firstName,
    alreadyTalking: input.alreadyTalking,
    noticesOn: input.noticesOn,
    jobs: input.jobs,
    boards: input.boards,
    now: input.now,
    urgency: input.urgency,
  };
  // D-104: "el 112" justo después de "¿Por cuál me consultás?" es el número del pedido. Se contesta con
  // ese pedido (la IA respondía sin mirarlo: "Verifico…").
  const lastBot = [...input.turns].reverse().find((t) => t.role === "assistant");
  const picked = lastBot && /¿Por cuál me consultás\?/.test(lastBot.content) ? /^\D{0,20}?\b(\d{1,7})\b\D{0,20}$/.exec(input.text) : null;
  if (picked) {
    const one = fixedFlow(`cómo va el pedido ${picked[1]}?`, ctx);
    if (one) return { reply: one, handoff: false, reason: null, source: "flow" };
  }
  // D-105: "lona" justo después de "¿de qué material es el trabajo?" es el material del trabajo nuevo: va
  // la respuesta armada con casilla, formato y requisitos (la IA a veces no repetía el formato).
  if (lastBot?.content === ASK_MATERIAL && (serviceFor(input.text) || boardFor(input.text, input.boards)) && !isQuestion(input.text)) {
    const job = fixedFlow(`quiero imprimir ${input.text}`, ctx);
    if (job && job !== ASK_MATERIAL) return { reply: job, handoff: false, reason: null, source: "flow" };
  }
  const fixedReply = fixedFlow(input.text, ctx);
  // D-099: si el cliente arrancó con "hola" y es el primer mensaje, la respuesta armada también saluda.
  const greets = /^\s*(hola+|buenas?( tardes| noches| d[ií]as)?|buen d[ií]a|holis)\b/i.test(input.text) && !input.alreadyTalking;
  const flow = fixedReply && greets && !/^¡Hola/.test(fixedReply) ? `¡Hola${input.firstName ? ` ${input.firstName}` : ""}! ${fixedReply}` : fixedReply;
  if (flow && isThanks(input.text)) return { reply: flow, handoff: false, reason: null, source: "flow" };
  // D-101: "???" o solo signos: se le pide que cuente qué necesita (la IA no tiene de dónde sacar nada).
  if (flow && !/[\p{L}\d]/u.test(input.text)) return { reply: flow, handoff: false, reason: null, source: "flow" };
  // D-101: con varios pedidos en curso y sin decir cuál, va la lista armada con la pregunta "¿por cuál?".
  // La IA contestaba por uno solo y prometía mandar el presupuesto.
  const active = input.jobs.filter((j) => j.status !== "Entregado" && j.status !== "Cancelado");
  // D-103: sin pedidos en curso la respuesta es un dato (no hay, o el último ya se entregó): va la armada.
  if (flow && (active.length > 1 || active.length === 0) && asksAboutOrders(input.text) && jobNumberIn(input.text) === null && !input.turns.some((t) => t.role === "assistant" && /¿Por cuál me consultás\?/.test(t.content))) {
    return { reply: flow, handoff: false, reason: null, source: "flow" };
  }
  // D-122: si pregunta por su archivo, se contesta con los datos del sistema, sin IA. En
  // la prueba con Ricardo (30/11) la IA dijo "el archivo no llegó" de un pedido que sí lo tenía.
  if (flow && asksAboutFile(input.text)) return { reply: flow, handoff: false, reason: null, source: "flow" };
  const kit = buildToolKit({ jobs: input.jobs, boards: input.boards, noticesOn: input.noticesOn, now: input.now, urgency: input.urgency });
  let answer: BotAnswer;
  try {
    answer = await input.llm(input.turns, kit);
  } catch (err) {
    // D-097: sin IA (caída, lenta o sin terminar), contesta lo fijo si hay; si no, queda para el equipo.
    if (flow) return { reply: flow, handoff: false, reason: null, source: "flow", tools: kit.used };
    throw err;
  }
  // D-098: si escribió la llamada a una herramienta en el texto, se saca; si era derivar, se deriva.
  const stripped = stripToolText(answer.reply);
  if (stripped.handoff && !answer.handoff) {
    return { reply: handoffReply(input.now), handoff: true, reason: stripped.handoff, source: "handoff", tools: [...kit.used, "derivar_a_asesor"] };
  }
  if (!answer.handoff) {
    // D-097, D-098: cada pregunta tiene su herramienta. Si la IA no la usó, su respuesta no sale de los
    // datos del sistema: va la respuesta armada. Si no hay armada y no usó ninguna, lo ve un asesor.
    const needed = toolFor(input.text, input.jobs);
    if (needed && !kit.used.includes(needed) && flow) return { reply: flow, handoff: false, reason: null, source: "flow", tools: kit.used };
    if (!kit.used.length && isQuestion(input.text) && !flow) {
      return { reply: handoffReply(input.now), handoff: true, reason: "Pregunta que el bot no puede responder con datos del sistema", source: "handoff", tools: kit.used };
    }
  }
  if (!stripped.text) {
    if (flow) return { reply: flow, handoff: false, reason: null, source: "flow", tools: kit.used };
    throw new Error("El modelo respondió solo con una herramienta");
  }
  let reply = dropFiller(plainText(fixMailboxes(toVoseo(stripped.text))));
  // D-106: si preguntó dónde quedan, cada sucursal que nombra va con su link del mapa.
  if (/\b(d[oó]nde|direcci[oó]n|ubicaci[oó]n|c[oó]mo llego|mapa|quedan|est[aá]n ubicad)/i.test(input.text)) reply = ensureMapLinks(reply);
  // D-104: el alias lo pide el cliente ("pedime el alias"); la IA a veces escribía "decime el alias".
  reply = reply.replace(/\bdecime el alias\b/gi, "pedime el alias");
  // D-101: el modelo a veces arranca en minúscula ("hola Lucía").
  reply = reply.replace(/^([¡¿"]?)(\p{Ll})/u, (_m, p: string, c: string) => p + c.toUpperCase());
  // D-101: "Buen día, Lucía! ¿en qué…" → "¡Buen día, Lucía! ¿En qué…".
  reply = reply.replace(/¿\s*(\p{Ll})/gu, (_m, c: string) => `¿${c.toUpperCase()}`);
  reply = reply.replace(/^(Hola|Buen d[ií]a|Buenas(?: tardes| noches)?)([^!?¡¿.\n]{0,30})!/u, "¡$1$2!");
  reply = reply.replace(/^(Hola|Buen d[ií]a|Buenas(?: tardes| noches)?)((?: \p{Lu}\p{L}+)?), ¿/u, "¡$1$2! ¿");
  // D-092: si la IA va a repetir lo mismo que ya dijo, no está entendiendo: lo ve un asesor.
  const same = (t: string) => t.toLowerCase().replace(/[^\p{L}\d]+/gu, " ").trim();
  const said = input.turns.filter((t) => t.role === "assistant").slice(-4).map((t) => same(t.content));
  if (!answer.handoff && said.includes(same(reply))) {
    return { reply: handoffReply(input.now), handoff: true, reason: "El bot iba a repetir la misma respuesta", source: "handoff" };
  }
  if (!input.noticesOn) reply = dropNoticePromises(reply);
  // D-061: si el cliente no dijo el material, la IA no elige casilla (tendía a mandar todo a dtf@).
  if (/@viavinilo\.com/i.test(reply) && !kit.used.includes("info_servicio") && !serviceFor(input.text) && !boardFor(input.text, input.boards)) {
    reply = dropSentencesWith(reply, /@viavinilo\.com/i);
    if (!reply) return { reply: ASK_MATERIAL, handoff: false, reason: null, source: "flow" };
  }
  // D-105: si explica cómo mandar el trabajo (da la casilla del servicio) y no dice el formato, se agrega
  // con los requisitos. La IA a veces daba casilla y sucursal sin formato ni resolución.
  const service = serviceFor(input.text);
  if (service && kit.used.includes("info_servicio") && reply.includes(service.email)) {
    const formatWord = service.formats.split(/[\s,(]/)[0]!;
    if (!reply.includes(formatWord)) {
      reply = `${reply} Formato: ${service.formats}.${service.requirements.length ? ` ${service.requirements.join(" ")}` : ""}`;
    }
  }
  return { ...answer, reply, source: "ai", tools: kit.used };
}

/**
 * D-130: lo que el cliente escribió desde la última respuesta, en orden, como un solo mensaje. `history`
 * va del más nuevo al más viejo. Solo los mensajes escritos (los que esperan al bot), no los archivos.
 */
export function unansweredText(history: readonly { direction: "IN" | "OUT"; channel: string; body: string; botStatus: string | null }[]): string {
  const run: string[] = [];
  for (const m of history) {
    // Un mensaje que el bot ya contestó o derivó cierra la tanda, aunque su respuesta tenga otra hora.
    if (m.direction === "OUT" || m.botStatus === "ANSWERED" || m.botStatus === "HANDOFF") break;
    if (m.channel === "APP" && m.botStatus) run.unshift(m.body);
  }
  return run.join("\n");
}

export interface BotRunResult {
  answered: number;
  handoffs: number;
  skipped: number;
  failed: number;
}

/**
 * Responde los mensajes del chat de la app que esperan al bot (D-056). Cada mensaje se toma con un
 * update condicional, así dos workers no responden dos veces. Antes de responder se vuelve a mirar:
 * - que el bot siga prendido en ese chat (es individual, D-057) y que el chat no esté derivado a un asesor;
 * - que nadie del equipo haya respondido después;
 * - que no haya un mensaje más nuevo del cliente: se responde solo el último, con todo el hilo.
 * D-130: el cliente suele escribir en varios mensajes seguidos. Un mensaje espera `bufferMs` sin otro
 * nuevo antes de responderse, y la respuesta lee juntos todos los que mandó desde la última respuesta.
 * Si mientras la IA piensa llega otro mensaje o un archivo, esa respuesta no sale: ya quedó vieja.
 */
export async function processBotReplies(
  prisma: PrismaClient,
  llm: Llm,
  opts: { limit?: number; now?: () => Date; bufferMs?: number } = {},
): Promise<BotRunResult> {
  const now = opts.now ?? (() => new Date());
  const result: BotRunResult = { answered: 0, handoffs: 0, skipped: 0, failed: 0 };
  const pending = await prisma.message.findMany({
    where: { botStatus: "PENDING", ...(opts.bufferMs ? { createdAt: { lte: new Date(Date.now() - opts.bufferMs) } } : {}) },
    orderBy: { createdAt: "asc" },
    take: opts.limit ?? 5,
    select: { id: true, conversationId: true, createdAt: true },
  });

  for (const msg of pending) {
    const { count } = await prisma.message.updateMany({ where: { id: msg.id, botStatus: "PENDING" }, data: { botStatus: "ANSWERING" } });
    if (count === 0) continue;
    const finish = (botStatus: "ANSWERED" | "HANDOFF" | "SKIPPED" | "ERROR") =>
      prisma.message.update({ where: { id: msg.id }, data: { botStatus } });

    const conv = await prisma.conversation.findUniqueOrThrow({
      where: { id: msg.conversationId },
      include: { customer: { select: { id: true, customerNumber: true, firstName: true, lastName: true, businessName: true, status: true } } },
    });
    const newer = () =>
      prisma.message.count({
        where: { conversationId: conv.id, createdAt: { gt: msg.createdAt }, OR: [{ direction: "OUT" }, { direction: "IN", channel: "APP" }] },
      });
    if (!conv.customer || !conv.botEnabled || conv.needsHuman || (await newer()) > 0) {
      await finish("SKIPPED");
      result.skipped++;
      continue;
    }

    const customer = conv.customer;
    // D-064: los tableros creados desde el ERP también los conoce el bot.
    const boards: ExtraBoard[] = (
      await prisma.sector.findMany({ where: { active: true, code: { notIn: [...SECTOR_CODES] } }, select: { name: true, inboxEmail: true } })
    ).map((s) => ({ name: s.name, email: s.inboxEmail }));
    const jobs = await prisma.jobOrder.findMany({
      where: { customerId: customer.id, deletedAt: null },
      orderBy: { createdAt: "desc" },
      take: 10,
      include: {
        sector: { select: { name: true, code: true } },
        // D-092: el motivo del último error de archivo, para decírselo al cliente.
        events: { where: { toStatus: "FILE_ERROR" }, orderBy: { createdAt: "desc" }, take: 1, select: { note: true, reason: { select: { label: true } } } },
        // D-094: para decir si el pedido tiene o no su archivo.
        files: { where: { deletedAt: null, purgedAt: null }, orderBy: { createdAt: "desc" }, select: { filename: true } },
      },
    });
    const history = await prisma.message.findMany({
      // D-061: después de un "/reset", el bot solo lee desde ahí.
      where: { conversationId: conv.id, createdAt: { lte: msg.createdAt, ...(conv.botResetAt ? { gt: conv.botResetAt } : {}) } },
      orderBy: { createdAt: "desc" },
      take: HISTORY,
      select: { direction: true, channel: true, body: true, fromBot: true, botStatus: true },
    });
    const text = unansweredText(history);
    const [notices, contacts, urgency] = await Promise.all([
      noticesOn(prisma),
      branchContacts(prisma),
      // D-153: el cupo es por tablero; el bot responde por el del último pedido. Sin pedidos, el texto de ayuda.
      jobs[0] ? readUrgencyAvailability(prisma, { code: jobs[0].sector.code }, now()) : Promise.resolve(undefined),
    ]);
    const alreadyTalking = history.some((m) => m.direction === "OUT");
    const botJobs = jobs.map((j) => ({
      label: formatJobNumber(j.number),
      sector: j.sector.name,
      status: JOB_STATUS_LABELS[customerStatus(j.status)],
      description: j.description,
      quotedAmount: j.quotedAmount?.toString() ?? null,
      depositRequired: j.depositRequired,
      depositPaid: j.depositPaidAt !== null,
      depositAmount: j.depositAmount?.toString() ?? null,
      estimatedReadyAt: j.estimatedReadyAt,
      createdAt: j.createdAt,
      files: j.files.map((f) => f.filename),
      hasLinks: j.externalLinks.length > 0,
      // D-166: problema del archivo o en espera (la tela del cliente); el mismo criterio que el aviso.
      ...botFileError(fileErrorState({ status: j.status, onHold: j.onHold, lastError: j.events[0] })),
      fileCheck: isBeforeQuote(j.status) ? ((j.fileCheck as { verdict?: BotJob["fileCheck"] } | null)?.verdict ?? null) : null,
      pickupBranch: j.pickupBranch,
      cancelBlocked: cancelBlockedFor(j.status, j.sector.code, contacts)?.text ?? null,
      canEdit: isCustomerEditable(j.status),
    }));
    const system = buildAgentPrompt({
      customerName: [customer.firstName, customer.lastName].filter(Boolean).join(" ") || customer.businessName || "Cliente",
      customerNumber: customer.customerNumber,
      pendingSignup: customer.status === "PENDING",
      jobs: botJobs,
      now: now(),
      // D-060: memoria por conversación. Si ya hubo una respuesta en el hilo, no se saluda de nuevo.
      alreadyTalking,
      noticesOn: notices,
      boards,
    });
    const turns: ChatTurn[] = [
      { role: "system", content: system },
      ...[...history].reverse().map((m): ChatTurn => ({
        role: m.direction === "IN" ? "user" : "assistant",
        content: `${m.channel === "MAIL" ? "[por mail] " : ""}${m.body.slice(0, 2000)}`,
      })),
    ];

    let answer: BotAnswer;
    try {
      answer = await decideAnswer({
        text,
        firstName: customer.firstName,
        alreadyTalking,
        noticesOn: notices,
        jobs: botJobs,
        boards,
        turns,
        llm,
        now: now(),
        urgency,
      });
    } catch (err) {
      // Sin respuesta del bot el mensaje queda para el equipo, como si el bot estuviera apagado.
      console.error(`[bot] no pudo responder en la conversación ${conv.id}:`, err instanceof Error ? err.message : err);
      await finish("ERROR");
      result.failed++;
      continue;
    }

    if ((await newer()) > 0) {
      await finish("SKIPPED");
      result.skipped++;
      continue;
    }

    await prisma.$transaction(async (tx) => {
      const out = await tx.message.create({
        data: { conversationId: conv.id, direction: "OUT", channel: "APP", body: answer.reply, fromBot: true },
      });
      await tx.conversation.update({
        where: { id: conv.id },
        data: {
          lastMessageAt: out.createdAt,
          lastMessagePreview: preview(answer.reply),
          customerUnread: { increment: 1 },
          // El mensaje del cliente sigue sin leer para el equipo: mientras el bot es nuevo, nadie deja de verlo.
          // Si deriva, además el bot se apaga en ese chat y el chat queda marcado "Pide asesor".
          ...(answer.handoff
            ? { needsHuman: true, needsHumanReason: answer.reason?.slice(0, 300) ?? "El bot derivó a un asesor", botEnabled: false }
            : {}),
        },
      });
      await tx.message.update({ where: { id: msg.id }, data: { botStatus: answer.handoff ? "HANDOFF" : "ANSWERED" } });
    });
    if (answer.handoff) result.handoffs++;
    else result.answered++;
  }
  return result;
}
