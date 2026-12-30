import { z } from "zod";
import { parseSetting } from "./customer-actions";

/**
 * D-206 (reemplaza los 30 días de D-015): a cuántos días de entregado o cancelado el pedido se borran sus
 * archivos. Lo configura el dueño. El mínimo cubre los reclamos: hasta hoy ningún pedido volvió de Entregado
 * después de 5 días.
 */
export const FILE_RETENTION_KEY = "file-retention-days";
export const DEFAULT_FILE_RETENTION_DAYS = 15;
export const MIN_FILE_RETENTION_DAYS = 5;
export const MAX_FILE_RETENTION_DAYS = 60;

export const fileRetentionSchema = z.object({ days: z.number().int().min(MIN_FILE_RETENTION_DAYS).max(MAX_FILE_RETENTION_DAYS) });
export type FileRetentionSetting = z.infer<typeof fileRetentionSchema>;

export const parseFileRetentionDays = (value: unknown): number =>
  parseSetting(value, fileRetentionSchema, { days: DEFAULT_FILE_RETENTION_DAYS }).days;
