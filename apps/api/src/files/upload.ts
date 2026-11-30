import { createHash, randomUUID } from "node:crypto";
import { BadRequestException, UnprocessableEntityException } from "@nestjs/common";
import { isAllowedFile, MAX_UPLOAD_BYTES, safeFileName, type MessageAttachment } from "@viavinilo/contracts";
import type { StorageService } from "./storage.service";

/** Lo que entrega multer con el archivo en memoria (no se usan los tipos de @types/multer). */
export interface UploadedFileLike {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

/** El nombre llega en latin1 desde multer: se pasa a UTF-8 para no romper tildes ("DiseÃ±o"). */
const originalName = (f: UploadedFileLike) => safeFileName(Buffer.from(f.originalname, "latin1").toString("utf8"));

/** Un archivo que sube el cliente o el equipo: tipo aceptado y hasta 150 MB. */
export function checkUpload(file: UploadedFileLike | undefined): asserts file is UploadedFileLike {
  if (!file) throw new BadRequestException("Elegí un archivo");
  if (!isAllowedFile(originalName(file))) {
    throw new UnprocessableEntityException("Ese tipo de archivo no se acepta. Mandá PDF, PNG, JPG, TIF, AI, EPS, PSD, CDR, SVG o ZIP.");
  }
  if (file.size > MAX_UPLOAD_BYTES) throw new UnprocessableEntityException("El archivo es muy grande: el máximo es 150 MB.");
}

/** Guarda el archivo con una clave única bajo `prefix` y devuelve lo que va en el mensaje y en el pedido. */
export async function storeUpload(storage: StorageService, prefix: string, file: UploadedFileLike): Promise<MessageAttachment & { checksum: string }> {
  const name = originalName(file);
  const key = `${prefix}/${randomUUID()}/${name}`;
  await storage.put(key, file.buffer);
  return {
    name,
    key,
    size: file.size,
    mime: file.mimetype || "application/octet-stream",
    checksum: createHash("sha256").update(file.buffer).digest("hex"),
  };
}
