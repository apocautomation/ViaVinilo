import { Prisma, type PrismaClient } from "@prisma/client";
import { detectPickupBranch, detectVariant, extractMeasures, MAIL_GROUPING_STATUSES, ownText, UNPRINTED_STATUSES } from "@viavinilo/contracts";
import { mentionsFile } from "./intent";

/**
 * D-145: el cliente manda los archivos en unos mails y la indicación en otro ("te paso 3 archivos para
 * calandra en tela Jersey Set Premium"), antes o después. La indicación se suma a los pedidos del mismo
 * cliente y la misma casilla que llegaron en este rato: queda en el pedido y, si nombra el material, la
 * medida o la sucursal, se cargan solos donde todavía no estaban.
 */
export const FOLLOW_UP_MS = 30 * 60_000;

/** Pasos en que todavía se puede sumar una indicación: antes de imprimir. */
const OPEN: Prisma.JobOrderWhereInput["status"] = { in: [...UNPRINTED_STATUSES] };

const MAX_NOTE_CHARS = 1500;
const time = new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Salta", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** Un mail sin archivo es una indicación si habla de archivos o trae medidas. Un "¿a qué hora cierran?" no. */
export function isInstruction(mail: { subject: string | null; text: string }): boolean {
  const own = ownText(mail.text);
  if (!own && !mail.subject) return false;
  return mentionsFile(mail) || extractMeasures(`${mail.subject ?? ""}\n${own}`).length > 0;
}

/** El texto de la indicación tal como lo escribió el cliente (sin lo citado de mails anteriores). */
const instructionText = (mail: { subject: string | null; text: string }) =>
  [mail.subject, ownText(mail.text)].filter((x): x is string => Boolean(x?.trim())).join(" · ").slice(0, MAX_NOTE_CHARS);

type JobForNote = { id: string; sectorId: string; status: string; description: string | null; variantId: string | null; pickupBranch: string | null; requestedSpecs: Prisma.JsonValue };

/** Lo que se le cambia a un pedido para sumarle la indicación. */
async function noteData(prisma: PrismaClient, job: JobForNote, note: string, at: Date): Promise<Prisma.JobOrderUpdateInput> {
  const specs = (job.requestedSpecs ?? {}) as { body?: string; measures?: unknown[] };
  const measures = Array.isArray(specs.measures) && specs.measures.length ? specs.measures : extractMeasures(note);
  const addedMeasures = !(Array.isArray(specs.measures) && specs.measures.length) && measures.length > 0;
  const variants = job.variantId ? [] : await prisma.sectorVariant.findMany({ where: { sectorId: job.sectorId, active: true }, select: { id: true, code: true, name: true } });
  const variantId = variants.length ? detectVariant(note, variants) : null;
  const body = `${specs.body ?? ""}\n\nIndicación en otro mail (${time.format(at)}): ${note}`.trim();
  return {
    requestedSpecs: { ...(specs as object), body, measures: measures as unknown as Prisma.InputJsonValue },
    ...(job.description ? {} : { description: note.slice(0, 120) }),
    ...(variantId ? { variant: { connect: { id: variantId } } } : {}),
    ...(job.pickupBranch ? {} : { pickupBranch: detectPickupBranch(note) }),
    // Con una medida nueva, el archivo se vuelve a controlar (D-086).
    ...(addedMeasures && job.status === "RECEIVED" ? { fileCheck: Prisma.DbNull } : {}),
  };
}

/**
 * Pedidos que recibieron un mail en este rato: los nuevos y, con D-191, los que juntaron otro mail (su
 * último cambio es de ahora aunque se hayan creado antes).
 */
const recentlyFed = (at: Date): Prisma.JobOrderWhereInput[] => {
  const since = new Date(at.getTime() - FOLLOW_UP_MS);
  return [{ createdAt: { gte: since } }, { status: { in: [...MAIL_GROUPING_STATUSES] }, updatedAt: { gte: since } }];
};

/** Caso 1: la indicación llega después de los archivos. Devuelve a qué pedidos se sumó. */
export async function addInstructionToRecentJobs(
  prisma: PrismaClient,
  args: { customerId: string; familyIds: string[]; mail: { subject: string | null; text: string }; at: Date },
): Promise<string[]> {
  if (!isInstruction(args.mail)) return [];
  const jobs = await prisma.jobOrder.findMany({
    where: { customerId: args.customerId, sectorId: { in: args.familyIds }, source: "EMAIL", deletedAt: null, status: OPEN, OR: recentlyFed(args.at) },
    orderBy: { createdAt: "asc" },
    select: { id: true, sectorId: true, status: true, description: true, variantId: true, pickupBranch: true, requestedSpecs: true },
  });
  const note = instructionText(args.mail);
  for (const job of jobs) await prisma.jobOrder.update({ where: { id: job.id }, data: await noteData(prisma, job, note, args.at) });
  return jobs.map((j) => j.id);
}

/** Caso 2: la indicación llegó antes. Se busca un mail sin archivo del cliente, a la misma casilla, en este rato. */
export async function instructionBefore(
  prisma: PrismaClient,
  args: { customerId: string; familyIds: string[]; at: Date },
): Promise<{ note: string; at: Date } | null> {
  const recent = await prisma.message.findMany({
    where: {
      direction: "IN",
      channel: "MAIL",
      sectorId: { in: args.familyIds },
      attachments: { equals: Prisma.DbNull },
      conversation: { customerId: args.customerId },
      createdAt: { gte: new Date(args.at.getTime() - FOLLOW_UP_MS), lte: args.at },
    },
    orderBy: { createdAt: "desc" },
    take: 5,
    select: { subject: true, body: true, createdAt: true },
  });
  const found = recent.find((m) => isInstruction({ subject: m.subject, text: m.body }));
  return found ? { note: instructionText({ subject: found.subject, text: found.body }), at: found.createdAt } : null;
}

/** Suma a un pedido recién creado la indicación que llegó antes. */
export async function addInstructionToJob(prisma: PrismaClient, jobId: string, instruction: { note: string; at: Date }) {
  const job = await prisma.jobOrder.findUniqueOrThrow({
    where: { id: jobId },
    select: { id: true, sectorId: true, status: true, description: true, variantId: true, pickupBranch: true, requestedSpecs: true },
  });
  await prisma.jobOrder.update({ where: { id: jobId }, data: await noteData(prisma, job, instruction.note, instruction.at) });
}
