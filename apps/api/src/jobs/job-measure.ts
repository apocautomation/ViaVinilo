import type { JobOrder, Prisma } from "@prisma/client";
import { specsObject } from "../common/mail-specs";

type MeasuredJob = Pick<JobOrder, "measure" | "description" | "requestedSpecs">;

/**
 * Lo que cambia en el pedido cuando el equipo corrige la medida (D-086), desde el lápiz o al cotizar (D-196).
 * `measureEdited` hace que la medida escrita a mano mande sobre las del mail (D-194). Los pedidos de la app
 * arrancan la descripción con la medida: se actualiza para que no quede la vieja (D-091).
 */
export function measureUpdate(job: MeasuredJob, measure: string | null): Prisma.JobOrderUpdateManyMutationInput {
  const { measure: old, description } = job;
  const renamed = old && measure && description?.startsWith(old) ? `${measure}${description.slice(old.length)}` : null;
  return {
    measure,
    requestedSpecs: { ...specsObject(job.requestedSpecs), measureEdited: true } as Prisma.InputJsonObject,
    ...(renamed ? { description: renamed } : {}),
  };
}
