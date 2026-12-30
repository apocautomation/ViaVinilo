import { BRANCHES, PAYMENTS } from "./help-content";
import { formatJobNumber } from "./job-number";
import { defaultPickupBranch } from "./pickup";
import type { FileCheckVerdictKind } from "./file-check-notices";
import type { FileErrorState } from "./file-error";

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

/** Lo que hace falta de un pedido para nombrarlo en un aviso. */
export type NoticeJobRef = Pick<NoticeJob, "number" | "description" | "sector">;

/**
 * "el pedido VV-000123 (58 x 100 cm) de DTF Textil", "los pedidos VV-000123 y VV-000124 de Calandrado" o,
 * de varios tableros, "los pedidos VV-000123 (DTF Textil) y VV-000124 (Calandrado)" (D-145).
 */
function ordersPhrase(jobs: readonly NoticeJobRef[]): string {
  const [first] = jobs;
  if (!first) return "tu pedido";
  if (jobs.length === 1) return `el pedido ${formatJobNumber(first.number)}${shortDescription(first.description)} de ${first.sector.name}`;
  const sameSector = jobs.every((j) => j.sector.name === first.sector.name);
  const labels = jobs.map((j) => (sameSector ? formatJobNumber(j.number) : `${formatJobNumber(j.number)} (${j.sector.name})`));
  return `los pedidos ${labels.slice(0, -1).join(", ")} y ${labels[labels.length - 1]}${sameSector ? ` de ${first.sector.name}` : ""}`;
}

/** "Recibimos tu archivo para el pedido VV-000123 (58 x 100 cm) de DTF Textil." En plural si son varios. */
function receivedLine(jobs: readonly NoticeJobRef[], resent: boolean): string {
  const many = jobs.length > 1;
  const files = resent ? (many ? "los archivos corregidos" : "el archivo corregido") : many ? "tus archivos" : "tu archivo";
  return `Recibimos ${files} para ${ordersPhrase(jobs)}.`;
}

const labelsOf = (jobs: readonly NoticeJobRef[]) => jobs.map((j) => formatJobNumber(j.number)).join(", ");

const fixFile = (sectorName: string) =>
  `Mandalo corregido por el chat de la app (con el clip) o por mail a la casilla de ${sectorName}, y lo seguimos.`;

/** D-204: en una casilla equivocada no hay nada que corregir: el detalle ya dice a dónde mandarlo si es de UV. */
export const nextStep = (sectorName: string, wrongMailbox: boolean) =>
  wrongMailbox ? `Si es para ${sectorName}, avisanos por el chat de la app y lo seguimos.` : fixFile(sectorName);

const withDetail = (detail: string | null | undefined) => (detail ? `: ${detail.replace(/[.\s]+$/, "")}` : "");

/** Aviso de un cambio de estado (D-060). */
export function noticeText(
  status: NoticeStatus,
  job: NoticeJob,
  /** `fileError`: por qué está en "Archivo con error" (D-166); se usa solo en ese paso. */
  opts: { firstName: string | null; fileError?: FileErrorState | null; resent?: boolean },
): { subject: string; text: string } {
  const label = formatJobNumber(job.number);
  const what = shortDescription(job.description);
  const hi = greeting(opts.firstName);
  switch (status) {
    case "RECEIVED":
      return receivedNoticeText([job], opts);
    case "FILE_ERROR":
      if (opts.fileError?.kind === "hold") {
        return {
          subject: `Tu pedido está en espera · ${label}`,
          text: `${hi} El pedido ${label}${what} quedó en espera${withDetail(opts.fileError.reason)}. Si tenés dudas, escribinos por el chat de la app.`,
        };
      }
      return {
        subject: `Hay que corregir el archivo · ${label}`,
        text: `${hi} El archivo del pedido ${label}${what} tiene un problema${withDetail(opts.fileError?.detail)}. ${nextStep(job.sector.name, opts.fileError?.wrongMailbox === true)}`,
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

/** Aviso de "Archivo recibido" para uno o varios pedidos que llegaron juntos (D-060, D-145). */
export function receivedNoticeText(jobs: readonly NoticeJobRef[], opts: { firstName: string | null; resent?: boolean }): { subject: string; text: string } {
  const many = jobs.length > 1;
  return {
    subject: `${many ? "Recibimos tus archivos" : "Recibimos tu archivo"} · ${labelsOf(jobs)}`,
    text: `${greeting(opts.firstName)} ${receivedLine(jobs, opts.resent ?? false)} ${many ? "Los revisamos" : "Lo revisamos"} y te pasamos el precio.`,
  };
}

/**
 * D-141: mensaje apenas se controla el archivo, según lo que dio el control. D-145: si llegaron varios
 * pedidos juntos con el mismo resultado, va uno solo que los nombra a todos. "Con un problema" es siempre
 * de un pedido, porque el problema de cada archivo es distinto.
 */
export function fileCheckNoticeText(
  kind: FileCheckVerdictKind,
  jobs: readonly NoticeJobRef[],
  opts: { firstName: string | null; detail?: string | null; resent?: boolean; wrongMailbox?: boolean },
): { subject: string; text: string } {
  const many = jobs.length > 1;
  const got = `${greeting(opts.firstName)} ${receivedLine(jobs, opts.resent ?? false)}`;
  const files = many ? "Recibimos tus archivos" : "Recibimos tu archivo";
  switch (kind) {
    case "ok":
      return {
        subject: `${files} · ${labelsOf(jobs)}`,
        text: `${got} En una primera revisión ${many ? "están todos bien" : "está todo bien"}: en breve te pasamos la cotización. Si encontramos algo, te avisamos.`,
      };
    case "review":
      return {
        subject: `${files} · ${labelsOf(jobs)}`,
        text: `${got} ${many ? "Los está revisando" : "Lo está revisando"} el equipo: te confirmamos si está todo bien junto con la cotización.`,
      };
    case "error":
      return {
        subject: `Hay que corregir el archivo · ${labelsOf(jobs)}`,
        text: `${got} Lo recibimos con un problema${withDetail(opts.detail)}. ${nextStep(jobs[0]?.sector.name ?? "tu servicio", opts.wrongMailbox === true)}`,
      };
  }
}

/**
 * D-172: una persona del taller pasó el pedido a "Archivo con error": el aviso de ese paso, con el motivo
 * (o que quedó en espera, D-166). Lo usan el aviso y su vista previa en Configuración.
 */
export function markedErrorNoticeText(job: NoticeJobRef, opts: { firstName: string | null; fileError: FileErrorState | null }): { subject: string; text: string } {
  return noticeText("FILE_ERROR", { ...job, quotedAmount: null, depositRequired: false, depositAmount: null }, opts);
}
