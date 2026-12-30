import type { DragEvent, MouseEvent } from "react";
import { Clock, Paperclip, ReceiptText } from "lucide-react";
import { DownloadButton } from "./download-button";
import { Select } from "../../select";
import {
  BEFORE_PRINT_STATUSES,
  destinationLabel,
  isBeforeQuote,
  URGENT_TAG,
  type BoardCard,
  type JobStatus,
  type MachineRef,
} from "@viavinilo/contracts";
import { ars, initials } from "../../ui";
import {
  ageLabel,
  FILE_CHECK_TITLE,
  isLate,
  isOpenJob,
  nextIntent,
  waitingDeposit,
  type BoardIntent,
} from "./board-rules";
import { LinkNote, NextButton, SideActions } from "./job-actions";

/** Siempre hora de Salta y en 24 h, sin importar cómo esté configurada la PC del taller. */
const TZ = "America/Argentina/Salta";
const readyAt = new Intl.DateTimeFormat("es-AR", {
  timeZone: TZ,
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const fullDate = new Intl.DateTimeFormat("es-AR", {
  timeZone: TZ,
  dateStyle: "short",
  timeStyle: "short",
  hourCycle: "h23",
});

export interface CardContext {
  now: number;
  busy: boolean;
  dragging: boolean;
  isOwner: boolean;
  /** La sucursal consulta (D-133): no arrastra, no asigna máquina ni descarga. Entrega con el botón (D-164). */
  readOnly: boolean;
  /** Pasos de la secuencia del tablero, para la barra de avance. */
  flow: readonly JobStatus[];
  machines: readonly MachineRef[];
  /** D-110: agrupado por opción, el encabezado del grupo ya dice cuántos son. */
  grouped: boolean;
  onIntent: (intent: BoardIntent) => void;
  onAssign: (machineId: string) => void;
  onDownload: () => void;
  onDragStart: () => void;
  onDragEnd: () => void;
}

/** D-166: urgente en rojo; un efecto especial de DTF Textil en verde. Urgente gana si es las dos cosas. */
const highlight = (card: BoardCard) => (card.urgent ? "urgent" : card.specialEffect ? "effect" : undefined);

/**
 * D-167: la marca adelante y la persona abajo, para que el taller sepa quién es. Sin marca, el nombre;
 * sin ninguno, el número de cliente.
 */
function customerDisplay({ business, name, number }: BoardCard["customer"]) {
  const title = business ?? name ?? `Cliente N.º ${number}`;
  return { title, subtitle: business && name ? `${name} · Cliente N.º ${number}` : `Cliente N.º ${number}`, line: business && name ? `${business} · ${name}` : title };
}

/** D-166: el motivo de "Archivo con error"; en espera va en otro color, porque no es un error del archivo. */
function FileErrorLine({ card, as: Tag }: { card: BoardCard; as: "span" | "div" }) {
  const e = card.fileError;
  if (!e) return null;
  const text = e.kind === "hold" ? `En espera: ${e.reason}` : e.detail;
  return text ? (
    <Tag className="error-reason" data-kind={e.kind}>
      {text}
    </Tag>
  ) : null;
}

const depositAmount = (card: BoardCard) => (card.depositAmount ? ars.format(Number(card.depositAmount)) : "");
const depositLabel = (card: BoardCard) =>
  `Esperando seña${card.depositAmount ? ` de ${depositAmount(card)}` : ""}`;

function dragProps(card: BoardCard, ctx: CardContext) {
  if (ctx.readOnly) return {};
  return {
    draggable: true,
    "aria-busy": ctx.busy,
    "data-dragging": ctx.dragging,
    onDragStart: (e: DragEvent) => {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", card.label);
      ctx.onDragStart();
    },
    onDragEnd: ctx.onDragEnd,
  };
}

function CardNumber({ card }: { card: BoardCard }) {
  return (
    <>
      {card.code}
      {card.code !== card.label && <small className="num-vv">{card.label}</small>}
    </>
  );
}

/** D-174: el cliente preguntó algo en su mensaje; hay que leerlo a tiempo para responderle. */
function QuestionMark({ card }: { card: BoardCard }) {
  if (!card.question) return null;
  return (
    <span className="ask-mark" role="img" aria-label="El cliente hizo una consulta" title="El cliente hizo una consulta en su mensaje: abrí el pedido para leerla">
      ?
    </span>
  );
}

function Age({ card, now, withTitle }: { card: BoardCard; now: number; withTitle?: boolean }) {
  return (
    <span
      className="age"
      data-late={isLate(card.createdAt, now)}
      title={withTitle ? fullDate.format(new Date(card.createdAt)) : undefined}
    >
      <Clock size={12} aria-hidden /> {ageLabel(card.createdAt, now)}
    </span>
  );
}

export function CardView({ card, compact, ctx }: { card: BoardCard; compact: boolean; ctx: CardContext }) {
  return compact ? <CompactCard card={card} ctx={ctx} /> : <FullCard card={card} ctx={ctx} />;
}

/** Tarjeta de 3 renglones (D-066). Al tocarla se abre el panel del pedido (D-079). */
function CompactCard({ card, ctx }: { card: BoardCard; ctx: CardContext }) {
  const open = () => ctx.onIntent({ kind: "panel", mode: "view" });
  return (
    <article className="card card-compact" data-destination={card.destination} data-highlight={highlight(card)} {...dragProps(card, ctx)}>
      {/* Es un div y no un botón para que la tarjeta se pueda arrastrar también en Firefox (D-086). */}
      <div
        role="button"
        tabIndex={0}
        className="card-toggle"
        onClick={open}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && open()}
        title="Abrir el pedido"
      >
        <span className="row">
          <span className="num" title={card.label}>
            <CardNumber card={card} />
            <QuestionMark card={card} />
          </span>
          <Age card={card} now={ctx.now} />
        </span>
        <span className="row">
          <span className="who-line">{customerDisplay(card.customer).line}</span>
          <CompactMarks card={card} />
        </span>
        {card.description && <CompactDescription card={card} />}
        <FileErrorLine card={card} as="span" />
        {card.receiptAt && <ReceiptLine />}
      </div>
      <NextButton
        next={card.next}
        size="sm"
        disabled={ctx.busy}
        onClick={() => ctx.onIntent(nextIntent(card))}
      />
    </article>
  );
}

/** D-132: el cliente mandó un comprobante: hay que revisarlo y registrar la seña o el pago. */
function ReceiptLine() {
  return (
    <span
      className="receipt-line"
      title="El cliente mandó un comprobante: revisalo en Conversaciones y registrá el pago"
    >
      <ReceiptText size={13} aria-hidden /> Comprobante recibido
    </span>
  );
}

function CompactMarks({ card }: { card: BoardCard }) {
  const check = isBeforeQuote(card.status) ? card.fileCheck?.verdict : undefined;
  return (
    <span className="mini">
      {card.urgent && <span className="urgent">{URGENT_TAG}</span>}
      {(check === "error" || check === "review") && (
        <span className={`dot ${check}`} title={card.fileCheck?.detail} />
      )}
      {card.quotedAmount && <span>{ars.format(Number(card.quotedAmount))}</span>}
      {waitingDeposit(card) && (
        <span className="warn" title={depositLabel(card)}>
          Seña{card.depositAmount ? ` ${depositAmount(card)}` : ""}
        </span>
      )}
    </span>
  );
}

function CompactDescription({ card }: { card: BoardCard }) {
  return (
    <span className="desc-line">
      {card.variant && (
        <b className="service-tag" title={card.variant.name}>
          {card.variant.code}
        </b>
      )}
      {card.service && <b className="service-tag">{card.service.name}</b>}
      <b className="service-tag tag-destination">→ {destinationLabel(card)}</b>
      {card.description}
    </span>
  );
}

/** Lo que en la tarjeta completa hace otra cosa: ahí el clic no abre el pedido. */
const CARD_CONTROLS = "button, a, .vv-select";

/** Tarjeta completa. D-205: abre el pedido al tocarla en cualquier parte; con el teclado, desde el número. */
function FullCard({ card, ctx }: { card: BoardCard; ctx: CardContext }) {
  const open = () => ctx.onIntent({ kind: "panel", mode: "view" });
  const openFromCard = (e: MouseEvent<HTMLElement>) => {
    if (!(e.target as Element).closest(CARD_CONTROLS)) open();
  };
  const active = isOpenJob(card);
  return (
    <article
      className="card card-full"
      data-destination={card.destination}
      data-highlight={highlight(card)}
      onClick={openFromCard}
      {...dragProps(card, ctx)}
    >
      <header>
        <button type="button" className="num num-btn" onClick={open} title="Abrir el pedido">
          <CardNumber card={card} />
        </button>
        <QuestionMark card={card} />
        <Age card={card} now={ctx.now} withTitle />
      </header>
      <CardWho card={card} />
      {card.description && <div className="desc">{card.description}</div>}
      <FileErrorLine card={card} as="div" />
      <StepsBar flow={ctx.flow} step={ctx.flow.indexOf(card.status)} />
      <CardChips card={card} grouped={ctx.grouped} />
      {active && !ctx.readOnly && (
        <MachineSelect card={card} machines={ctx.machines} disabled={ctx.busy} onChange={ctx.onAssign} />
      )}
      {isBeforeQuote(card.status) && <ReceivedFileCheck card={card} />}
      {card.fileCount > 0 && BEFORE_PRINT_STATUSES.includes(card.status) && !ctx.readOnly && (
        <DownloadButton downloaded={card.filesDownloaded} onClick={ctx.onDownload} label="Descargar archivo" />
      )}
      <NextButton
        next={card.next}
        size="big"
        disabled={ctx.busy}
        onClick={() => ctx.onIntent(nextIntent(card))}
      />
      <CardSideActions card={card} ctx={ctx} />
    </article>
  );
}

function CardSideActions({ card, ctx }: { card: BoardCard; ctx: CardContext }) {
  if (card.other.length === 0 && !(ctx.isOwner && card.next === "DEPOSIT_RECEIVED")) return null;
  return (
    <div className="actions">
      <SideActions
        next={card.next}
        other={card.other}
        isOwner={ctx.isOwner}
        disabled={ctx.busy}
        onPick={(mode) => ctx.onIntent({ kind: "panel", mode })}
      />
    </div>
  );
}

function CardWho({ card }: { card: BoardCard }) {
  const who = customerDisplay(card.customer);
  return (
    <div className="who">
      <span className="avatar avatar-sm">{initials(who.title)}</span>
      <span>
        {who.title}
        <small>{who.subtitle}</small>
      </span>
    </div>
  );
}

/** Barra de avance: un segmento por paso de la secuencia del tablero. */
function StepsBar({ flow, step }: { flow: readonly JobStatus[]; step: number }) {
  if (step < 0) return null;
  return (
    <div className="steps" aria-label={`Paso ${step + 1} de ${flow.length}`}>
      {flow.map((s, i) => (
        <span key={s} data-done={i <= step} />
      ))}
    </div>
  );
}

function MoneyChips({ card }: { card: BoardCard }) {
  return (
    <>
      {card.quotedAmount && <span className="chip chip-brand">{ars.format(Number(card.quotedAmount))}</span>}
      {waitingDeposit(card) && <span className="chip chip-warn">{depositLabel(card)}</span>}
      {card.receiptAt && (
        <span className="chip chip-receipt">
          <ReceiptText size={12} aria-hidden /> Comprobante recibido
        </span>
      )}
    </>
  );
}

function CardChips({ card, grouped }: { card: BoardCard; grouped: boolean }) {
  return (
    <div className="chips">
      {card.urgent && <span className="chip chip-urgent">{URGENT_TAG}</span>}
      {card.service && <span className="chip chip-brand">{card.service.name}</span>}
      <span className="chip">
        <Paperclip size={12} aria-hidden /> {card.fileCount} {card.fileCount === 1 ? "archivo" : "archivos"}
      </span>
      {card.linkCount > 0 && <span className="chip">{card.linkCount} link</span>}
      <MoneyChips card={card} />
      <span className="chip chip-destination">{destinationLabel(card)}</span>
      <MaterialChip card={card} />
      {!grouped && card.sameMaterialCount > 0 && (
        <span className="chip chip-brand">+{card.sameMaterialCount} con la misma opción</span>
      )}
      {card.estimatedReadyAt && (
        <span className="chip">Listo {readyAt.format(new Date(card.estimatedReadyAt))}</span>
      )}
    </div>
  );
}

function MaterialChip({ card }: { card: BoardCard }) {
  if (card.variant) {
    return (
      <span className="chip chip-brand" title={card.variant.name}>
        {card.variant.code} · {card.variant.name}
      </span>
    );
  }
  return card.material ? <span className="chip">{card.material.name}</span> : null;
}

function MachineSelect({
  card,
  machines,
  disabled,
  onChange,
}: {
  card: BoardCard;
  machines: readonly MachineRef[];
  disabled: boolean;
  onChange: (id: string) => void;
}) {
  return (
    <Select
      value={card.machine?.id ?? ""}
      onChange={onChange}
      disabled={disabled}
      ariaLabel={`Máquina de ${card.label}`}
      options={[
        { value: "", label: "Sin máquina asignada" },
        ...machines.map((m) => ({ value: m.id, label: m.name })),
      ]}
    />
  );
}

/** Resultado del control automático del archivo mientras el pedido está recibido (D-065). */
function ReceivedFileCheck({ card }: { card: BoardCard }) {
  const check = card.fileCheck;
  if (!check) return null;
  return (
    <>
      {(check.verdict === "error" || check.verdict === "review") && (
        <p className={`file-check ${check.verdict}`} title={check.detail}>
          <b>{FILE_CHECK_TITLE[check.verdict]}:</b> {check.detail}
        </p>
      )}
      {check.verdict === "ok" && <p className="file-check ok">Archivo controlado: {check.detail}</p>}
      {/* D-071: aunque no se pudo decidir, el dato del archivo le sirve al operador para cotizar. */}
      {check.verdict === "unknown" && check.hint && <p className="file-check hint">{check.hint}</p>}
      <LinkNote check={check} />
    </>
  );
}
