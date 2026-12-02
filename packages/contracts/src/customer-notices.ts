import { BRANCHES, PAYMENTS } from "./help-content";
import { formatJobNumber } from "./job-number";
import { defaultPickupBranch } from "./pickup";
import type { FileCheckNoticeKind } from "./file-check-notices";

/**
 * Textos de los avisos automáticos al cliente: los de estado (D-060) y los del control del archivo
 * (D-141). Van igual por el chat de la app y por mail, nunca por WhatsApp (R-NOT-1). Están juntos para
 * que el saludo, la forma de nombrar el pedido y las instrucciones no se separen.
 */
export const NOTICE_STATUSES = ["RECEIVED", "FILE_ERROR", "QUOTED", "READY"] as const;
export type NoticeStatus = (typeof NOTICE_STATUSES)[number];

const ars = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", minimumFractionDigits: 2 });

export interface NoticeJob {
  number: number;
  description: string | null;
  sector: { code: string; name: string };
  quotedAmount: string | null;
  depositRequired: boolean;
  depositAmount: string | null;
  /** Sucursal elegida para retirar (D-083). Sin dato: la del servicio. */
  pickupBranch?: string | null;
}

const greeting = (firstName: string | null) => (firstName ? `¡Hola ${firstName}!` : "¡Hola!");

/** D-091: la descripción va recortada; entera hacía los avisos larguísimos. */
function shortDescription(description: string | null): string {
  const short = (description ?? "").replace(/\s+/g, " ").trim();
  return short ? ` (${short.length > 60 ? `${short.slice(0, 57).trimEnd()}…` : short})` : "";
}

/** "Recibimos tu archivo para el pedido VV-000123 (58 x 100 cm) de DTF Textil." */
const receivedLine = (job: Pick<NoticeJob, "number" | "description" | "sector">, resent: boolean) =>
  `Recibimos ${resent ? "el archivo corregido" : "tu archivo"} para el pedido ${formatJobNumber(job.number)}${shortDescription(job.description)} de ${job.sector.name}.`;

const fixFile = (sectorName: string) =>
  `Mandalo corregido por el chat de la app (con el clip) o por mail a la casilla de ${sectorName}, y lo seguimos.`;

const withDetail = (detail: string | null | undefined) => (detail ? `: ${detail.replace(/[.\s]+$/, "")}` : "");

/** Aviso de un cambio de estado (D-060). */
export function noticeText(
  status: NoticeStatus,
  job: NoticeJob,
  opts: { firstName: string | null; reason?: string | null; resent?: boolean },
): { subject: string; text: string } {
  const label = formatJobNumber(job.number);
  const what = shortDescription(job.description);
  const hi = greeting(opts.firstName);
  switch (status) {
    case "RECEIVED":
      return { subject: `Recibimos tu archivo · ${label}`, text: `${hi} ${receivedLine(job, opts.resent ?? false)} Lo revisamos y te pasamos el precio.` };
    case "FILE_ERROR":
      return {
        subject: `Hay que corregir el archivo · ${label}`,
        text: `${hi} El archivo del pedido ${label}${what} tiene un problema${withDetail(opts.reason)}. ${fixFile(job.sector.name)}`,
      };
    case "QUOTED": {
      const price = job.quotedAmount ? ars.format(Number(job.quotedAmount)) : null;
      const pay = PAYMENTS[defaultPickupBranch(job.sector.code) === "san-juan" ? 1 : 0]!;
      const deposit = job.depositRequired
        ? ` Para empezar necesitamos la seña${job.depositAmount ? ` de ${ars.format(Number(job.depositAmount))}` : " del 50%"}. Pagás por ${pay.method}: ${pay.lines.join(" · ")}. Mandanos el comprobante por el chat de la app.`
        : " Ya entra a producción.";
      return { subject: `Tu pedido está cotizado · ${label}`, text: `${hi} Tu pedido ${label}${what} está cotizado${price ? `: ${price}` : ""}.${deposit}` };
    }
    case "READY": {
      // D-083: se avisa la sucursal que eligió el cliente; si no eligió, la del servicio.
      const b = BRANCHES.find((x) => x.id === job.pickupBranch) ?? BRANCHES[defaultPickupBranch(job.sector.code) === "san-juan" ? 1 : 0]!;
      return {
        subject: `Tu pedido está listo para retirar · ${label}`,
        text: `${hi} Tu pedido ${label}${what} está terminado y listo para retirar en ${b.name}, ${b.address} (${b.hours.map((h) => `${h.days} ${h.time}`).join("; ")}). Si lo retira un cadete, tiene que entrar al local.`,
      };
    }
  }
}

/** D-141: mensaje apenas se controla el archivo, según lo que dio el control. */
export function fileCheckNoticeText(
  kind: FileCheckNoticeKind,
  job: Pick<NoticeJob, "number" | "description" | "sector">,
  opts: { firstName: string | null; detail?: string | null; resent?: boolean },
): { subject: string; text: string } {
  const label = formatJobNumber(job.number);
  const got = `${greeting(opts.firstName)} ${receivedLine(job, opts.resent ?? false)}`;
  switch (kind) {
    case "ok":
      return { subject: `Recibimos tu archivo · ${label}`, text: `${got} En una primera revisión está todo bien: en breve te pasamos la cotización. Si encontramos algo, te avisamos.` };
    case "review":
      return { subject: `Recibimos tu archivo · ${label}`, text: `${got} Lo está revisando el equipo: te confirmamos si está todo bien junto con la cotización.` };
    case "error":
      return { subject: `Hay que corregir el archivo · ${label}`, text: `${got} Lo recibimos con un problema${withDetail(opts.detail)}. ${fixFile(job.sector.name)}` };
  }
}
