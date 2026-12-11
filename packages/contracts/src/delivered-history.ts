import { z } from "zod";
import { parseSetting } from "./customer-actions";

/**
 * D-184: cuántos días se siguen viendo los pedidos entregados, en la columna Entregados del tablero y,
 * al buscar un cliente, en Trabajos por cliente. Lo configura el dueño.
 */
export const DELIVERED_DAYS_KEY = "delivered-days";
export const DEFAULT_DELIVERED_DAYS = 10;
export const MAX_DELIVERED_DAYS = 30;

export const deliveredDaysSchema = z.object({ days: z.number().int().min(1).max(MAX_DELIVERED_DAYS) });
export type DeliveredDaysSetting = z.infer<typeof deliveredDaysSchema>;

export const parseDeliveredDays = (value: unknown): number =>
  parseSetting(value, deliveredDaysSchema, { days: DEFAULT_DELIVERED_DAYS }).days;

const DAY_MS = 86_400_000;

/** Desde cuándo se ven los entregados: 1 día es solo hoy; 10 días, hoy y los 9 anteriores. Salta no tiene horario de verano. */
export const deliveredSince = (startOfToday: Date, days: number): Date => new Date(startOfToday.getTime() - (days - 1) * DAY_MS);
