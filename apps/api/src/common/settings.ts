import type { z } from "zod";
import { parseSetting } from "@viavinilo/contracts";
import type { PrismaService } from "../prisma/prisma.service";

/** Una configuración del dueño (AppSetting). Si no está cargada o no es válida, vale la de fábrica. */
export async function readSetting<T>(prisma: PrismaService, key: string, schema: z.ZodType<T>, fallback: T): Promise<T> {
  const row = await prisma.appSetting.findUnique({ where: { key } });
  return parseSetting(row?.value, schema, fallback);
}
