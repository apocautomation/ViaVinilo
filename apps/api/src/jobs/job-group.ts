import { Prisma, type JobSource } from "@prisma/client";
import { formatJobNumber, GROUPABLE_STATUSES, ownText, type JobStatus } from "@viavinilo/contracts";

/** Lo que se guarda del texto de todos los mails juntos en el pedido. */
const GROUPED_BODY_CHARS = 8000;

export type GroupableJob = {
  id: string;
  customerId: string;
  sectorId: string;
  status: JobStatus;
  source: JobSource;
  urgent: boolean;
};

/**
 * Los pedidos con los que se puede juntar `job`: del mismo cliente y del mismo tablero o sub-servicio. Las
 * mismas condiciones que `canGroup` de contracts: si cambia una, cambia la otra.
 */
export const groupTargetsWhere = (job: GroupableJob): Prisma.JobOrderWhereInput => ({
  id: { not: job.id },
  customerId: job.customerId,
  sectorId: job.sectorId,
  source: "EMAIL",
  urgent: false,
  status: { in: [...GROUPABLE_STATUSES] },
  deletedAt: null,
});

const specsObject = (value: Prisma.JsonValue): Record<string, unknown> => (value && typeof value === "object" && !Array.isArray(value) ? value : {});
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const textOf = (value: unknown) => (typeof value === "string" ? value : "");

export const mailSubject = (specs: Prisma.JsonValue) => textOf(specsObject(specs).subject) || null;

/**
 * D-194: lo que pidió el cliente en los dos mails, en el pedido que queda. El texto del otro mail va debajo
 * (sin lo citado); si se pasa del largo, se pierde lo más viejo. Las medidas se suman: los metros cuentan
 * todo. `groupedMailIds` guarda los mails juntados: el control del archivo lo deja para el equipo (D-191) y
 * el mismo mail leído de nuevo no crea otro pedido. La medida corregida a mano (`measureEdited`, D-086) era
 * de un solo pedido: se saca, así cuentan las medidas de los dos. La nota del cliente desde la app también pasa.
 */
export function mergedSpecs(kept: Prisma.JsonValue, joined: { requestedSpecs: Prisma.JsonValue; sourceMessageId: string | null }) {
  const a = specsObject(kept);
  const b = specsObject(joined.requestedSpecs);
  const subject = mailSubject(joined.requestedSpecs);
  const own = [ownText(textOf(b.body)).trim(), textOf(b.note)].filter(Boolean).join("\n");
  const text = `Otro mail${subject ? ` («${subject}»)` : ""}: ${own}`;
  return {
    ...a,
    measureEdited: undefined,
    body: [textOf(a.body), text].filter(Boolean).join("\n\n").slice(-GROUPED_BODY_CHARS),
    measures: [...listOf(a.measures), ...listOf(b.measures)],
    groupedMailIds: [...listOf(a.groupedMailIds), ...(joined.sourceMessageId ? [joined.sourceMessageId] : []), ...listOf(b.groupedMailIds)],
  } as Prisma.InputJsonValue;
}

/** El renglón del historial del pedido que queda. */
export function groupNote(joined: { number: number; requestedSpecs: Prisma.JsonValue; files: { filename: string }[] }) {
  const subject = mailSubject(joined.requestedSpecs);
  const files = joined.files.map((f) => f.filename).join(", ") || "sin archivos";
  return `Se juntó el ${formatJobNumber(joined.number)}${subject ? ` («${subject}»)` : ""}: ${files}`.slice(0, EVENT_NOTE_MAX);
}

/** Largo máximo de la nota de un renglón del historial. */
const EVENT_NOTE_MAX = 600;

type LinkState = { externalLinks: string[]; linksFetchedAt: Date | null; linksNote: string | null };

const pending = (job: LinkState) => job.externalLinks.length > 0 && job.linksFetchedAt === null;

/**
 * Los links de los dos pedidos. Si los del otro todavía no se bajaron, se bajan en el que queda (D-157; los
 * del que queda, ya bajados, no se duplican: el archivo de un link tiene clave fija por pedido). Si ya se
 * bajaron, sus archivos vienen con el pedido y no se vuelven a bajar: el que queda toma esa fecha si no tenía
 * links esperando, y los avisos de link vencido se suman.
 */
export function mergedLinks(kept: LinkState, joined: LinkState): Pick<Prisma.JobOrderUncheckedUpdateInput, "externalLinks" | "linksFetchedAt" | "linksNote"> {
  const added = joined.externalLinks.filter((l) => !kept.externalLinks.includes(l));
  const externalLinks = [...kept.externalLinks, ...added];
  if (added.length && pending(joined)) return { externalLinks, linksFetchedAt: null, linksNote: null };
  return {
    externalLinks,
    linksFetchedAt: pending(kept) ? null : (kept.linksFetchedAt ?? joined.linksFetchedAt),
    linksNote: [kept.linksNote, joined.linksNote].filter(Boolean).join(" · ") || null,
  };
}
