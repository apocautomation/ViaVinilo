import type { Prisma } from "@prisma/client";
import type { z } from "zod";
import { parseSetting } from "@viavinilo/contracts";
import type { AuditService } from "../audit/audit.service";
import type { PrismaService } from "../prisma/prisma.service";

/** Una configuración del dueño (AppSetting). Si no está cargada o no es válida, vale la de fábrica. */
export async function readSetting<T>(prisma: PrismaService, key: string, schema: z.ZodType<T>, fallback: T): Promise<T> {
  const row = await prisma.appSetting.findUnique({ where: { key } });
  return parseSetting(row?.value, schema, fallback);
}

/** Guarda una configuración del dueño y deja en auditoría cómo estaba antes. */
export async function writeSetting<T extends Prisma.InputJsonObject>(
  db: { prisma: PrismaService; audit: AuditService },
  key: string,
  before: T,
  value: T,
  userId: string,
): Promise<T> {
  await db.prisma.$transaction(async (tx) => {
    await tx.appSetting.upsert({ where: { key }, create: { key, value, updatedById: userId }, update: { value, updatedById: userId } });
    await db.audit.log({ entity: "AppSetting", entityId: key, action: "update", userId, before, after: value }, tx);
  });
  return value;
}
