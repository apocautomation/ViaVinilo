import { MAX_UPLOAD_BYTES, type SectorRef } from "@viavinilo/contracts";
import { SECTOR_OF } from "./services";

/**
 * Tablero donde entra un trabajo según el servicio elegido: los servicios de la Ayuda tienen su
 * tablero fijo (D-062) y los tableros creados desde el ERP se eligen como `sector:CODIGO` (D-064).
 */
export function sectorCodeFor(serviceId: string | null, extra: readonly SectorRef[]): string | undefined {
  if (!serviceId) return undefined;
  return extra.find((x) => `sector:${x.code}` === serviceId)?.code ?? SECTOR_OF[serviceId];
}

/** El aviso si el archivo supera el máximo de la API (150 MB), o null si se puede subir. */
export function fileSizeError(file: { size: number }): string | null {
  return file.size > MAX_UPLOAD_BYTES ? "El archivo es muy grande: el máximo es 150 MB." : null;
}

export const progressPercent = (fraction: number) => Math.round(fraction * 100);

/** Lo que el cliente completó en "Modificar este pedido" (D-120). Vacío es "no cambia". */
export interface EditFields {
  width: string;
  height: string;
  unit: "cm" | "m";
  copies: string;
  variant: string | null;
  file: { name: string } | null;
  fileMode: "replace" | "add";
  note: string;
}

/** La medida en cm, null si no la cambia, o "invalid" si quedó a medias o en cero. */
function editMeasure(f: Pick<EditFields, "width" | "height" | "unit">): Record<string, string> | null | "invalid" {
  if (f.width === "" && f.height === "") return null;
  const cm = (v: string) => Number(v.replace(",", ".")) * (f.unit === "m" ? 100 : 1);
  const w = cm(f.width);
  const h = cm(f.height);
  return w > 0 && h > 0 ? { widthCm: String(w), heightCm: String(h) } : "invalid";
}

/**
 * Los campos a mandar a `POST /app/jobs/:n/edit` (sin el archivo), o null si no hay nada para guardar o
 * falta completar algo (una medida a medias o en cero, copias en cero).
 */
export function editFields(f: EditFields, currentCopies: number | null): Record<string, string> | null {
  const measure = editMeasure(f);
  if (measure === "invalid" || (f.copies !== "" && Number(f.copies) < 1)) return null;
  const out: Record<string, string> = {
    ...measure,
    ...(f.copies !== "" && Number(f.copies) !== currentCopies ? { copies: f.copies } : {}),
    ...(f.variant ? { variant: f.variant } : {}),
    ...(f.note.trim() ? { note: f.note.trim() } : {}),
    ...(f.file ? { fileMode: f.fileMode } : {}),
  };
  return Object.keys(out).length ? out : null;
}
