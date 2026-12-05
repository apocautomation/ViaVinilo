import type { Prisma, PrismaClient } from "@prisma/client";
import {
  fitsUrgencyQuota,
  jobMeters,
  parseUrgencyQuotaSetting,
  quotaForSector,
  roundMeters,
  URGENCY_FREE_STATUSES,
  URGENCY_QUOTA_KEY,
  urgencyAvailability,
  type UrgencyAvailability,
} from "@viavinilo/contracts";
import { asksUrgency } from "./intent";
import type { ParsedMail } from "./parse";

/** Mismo lock transaccional que la API para serializar reservas del cupo en curso. */
export const URGENCY_LOCK_ID = 151_001;

export const URGENCY_NO_MEASURE_REASON = "Pidió servicio de urgencia sin medidas";
export const URGENCY_CLOSED_REASON = "Pidió urgencia fuera de horario";
export const URGENCY_FULL_REASON = "Pidió urgencia y no hay cupo";

type Db = PrismaClient | Prisma.TransactionClient;

/** Lee el cupo del tablero del sector y sus metros urgentes en curso (D-151, D-153). */
export async function readUrgencyAvailability(db: Db, where: { id: string } | { code: string }, now = new Date()): Promise<UrgencyAvailability> {
  const sector = await db.sector.findUniqueOrThrow({
    where,
    select: { id: true, code: true, parent: { select: { id: true, code: true } } },
  });
  const board = sector.parent ?? sector;
  const [row, active] = await Promise.all([
    db.appSetting.findUnique({ where: { key: URGENCY_QUOTA_KEY } }),
    db.jobOrder.findMany({
      where: {
        urgent: true,
        deletedAt: null,
        status: { notIn: [...URGENCY_FREE_STATUSES] },
        OR: [{ sectorId: board.id }, { sector: { parentId: board.id } }],
      },
      select: { measure: true, requestedSpecs: true },
    }),
  ]);
  const setting = quotaForSector(parseUrgencyQuotaSetting(row?.value), board.code);
  const used = roundMeters(active.reduce((sum, j) => sum + (jobMeters(j) ?? 0), 0));
  return urgencyAvailability(setting, used, now);
}

/**
 * Resuelve si un mail entrante que pide servicio de urgencia entra urgente o queda normal + "Pide asesor".
 * Debe llamarse dentro de una transacción con `pg_advisory_xact_lock(URGENCY_LOCK_ID)`.
 */
export async function decideMailUrgency(
  db: Db,
  mail: Pick<ParsedMail, "subject" | "text" | "measures" | "copies">,
  sectorId: string,
  now: Date,
): Promise<{ urgent: boolean; handoffReason: string | null }> {
  if (!asksUrgency(mail)) return { urgent: false, handoffReason: null };
  const meters = jobMeters({ requestedSpecs: { measures: mail.measures, copies: mail.copies ?? 1 } });
  if (meters === null) return { urgent: false, handoffReason: URGENCY_NO_MEASURE_REASON };
  const avail = await readUrgencyAvailability(db, { id: sectorId }, now);
  if (avail.reason === "closed") return { urgent: false, handoffReason: URGENCY_CLOSED_REASON };
  if (!fitsUrgencyQuota(avail, meters)) return { urgent: false, handoffReason: URGENCY_FULL_REASON };
  return { urgent: true, handoffReason: null };
}
