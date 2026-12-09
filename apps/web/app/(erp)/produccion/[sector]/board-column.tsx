import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, FileText, MoreVertical } from "lucide-react";
import type { BoardCard, BoardColumn, JobStatus } from "@viavinilo/contracts";
import { dropVerdict } from "./board-rules";
import { CardView, type CardContext } from "./board-card";
import { groupByMaterial, type MaterialGroup } from "./material-groups";
import { MENU_WIDTH, menuPosition, type MenuPlace } from "./column-menu";
import { CARD_ORDER_LABELS, sortCards, type CardOrder, type ColumnMoves } from "./column-order";

/** Color de cada columna (punto del encabezado y borde de la tarjeta). */
const STATUS_COLOR: Partial<Record<JobStatus, string>> = {
  PENDING_SIGNUP: "var(--color-neutral-400)",
  RECEIVED: "var(--color-brand-500)",
  // D-168: la preparación del archivo sigue en el mismo azul, más oscuro a cada paso.
  DOWNLOADED: "var(--color-brand-600)",
  PREPARED: "var(--color-brand-700)",
  FILE_ERROR: "var(--color-danger)",
  QUOTED: "var(--color-accent-500)",
  DEPOSIT_RECEIVED: "var(--color-warning-500)",
  PRINTED: "var(--color-navy-500)",
  CALENDERING: "var(--color-navy-400)",
  READY: "var(--color-success-500)",
  DELIVERED: "var(--color-success-700)",
};

const columnColor = (col: BoardColumn) =>
  col.key === "AWAITING_DEPOSIT" ? "var(--color-warning)" : STATUS_COLOR[col.status];

export interface ColumnProps {
  col: BoardColumn;
  /** Número de paso en la secuencia, o -1 si la columna no es un paso (error, alta, esperando seña). */
  step: number;
  compact: boolean;
  grouped: boolean;
  isOwner: boolean;
  dragging: BoardCard | null;
  over: boolean;
  onDragOver: () => void;
  onDrop: () => void;
  /** Lo que cada tarjeta necesita del tablero. */
  cardContext: (card: BoardCard) => CardContext;
  order: CardOrder;
  onOrder: (order: CardOrder) => void;
  moves: ColumnMoves;
}

/** Una opción del menú: con clic, Enter o espacio hace lo suyo y cierra el menú. */
function MenuItem({ role, checked, onPick, children }: { role: "menuitem" | "menuitemradio"; checked?: boolean; onPick: () => void; children: React.ReactNode }) {
  return (
    <li
      role={role}
      aria-checked={checked}
      tabIndex={0}
      onClick={onPick}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        onPick();
      }}
    >
      {children}
    </li>
  );
}

/** D-169: correr la columna o volver al orden de los pasos; solo lo que se puede hacer. */
function ColumnMoveItems({ moves, pick }: { moves: ColumnMoves; pick: (action: () => void) => () => void }) {
  const items = [
    { action: moves.left, label: "Mover a la izquierda", icon: <ArrowLeft size={16} aria-hidden /> },
    { action: moves.right, label: "Mover a la derecha", icon: <ArrowRight size={16} aria-hidden /> },
    { action: moves.reset, label: "Volver al orden de los pasos", icon: null },
  ].filter((item): item is typeof item & { action: () => void } => item.action !== null);
  if (!items.length) return null;
  return (
    <>
      <li role="separator" className="column-menu-sep" />
      {items.map((item) => (
        <MenuItem key={item.label} role="menuitem" onPick={pick(item.action)}>
          <span>{item.label}</span>
          {item.icon}
        </MenuItem>
      ))}
    </>
  );
}

/** Menú ⋮ del encabezado de la columna: cómo se ordenan sus tarjetas (D-130) y dónde se ve (D-169). */
function ColumnMenu({ label, order, onOrder, moves }: { label: string; order: CardOrder; onOrder: (order: CardOrder) => void; moves: ColumnMoves }) {
  const [at, setAt] = useState<MenuPlace | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const open = at !== null;
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !root.current?.contains(e.target as Node) && setAt(null);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAt(null);
    // Fijo a la pantalla: si se mueve el tablero, se cierra en vez de quedar suelto.
    const away = () => setAt(null);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    window.addEventListener("resize", away);
    document.addEventListener("scroll", away, true);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
      window.removeEventListener("resize", away);
      document.removeEventListener("scroll", away, true);
    };
  }, [open]);
  const toggle = (button: HTMLButtonElement) => setAt(open ? null : menuPosition(button.getBoundingClientRect(), { width: window.innerWidth, height: window.innerHeight }));
  const pick = (action: () => void) => () => {
    action();
    setAt(null);
  };
  return (
    <div ref={root} className="column-menu">
      <button type="button" className="column-menu-btn" aria-label={`Opciones de ${label}`} aria-haspopup="menu" aria-expanded={open} onClick={(e) => toggle(e.currentTarget)}>
        <MoreVertical size={16} aria-hidden />
      </button>
      {at && (
        <ul role="menu" className="vv-select-list column-menu-list" aria-label={`Opciones de ${label}`} style={{ ...at, width: MENU_WIDTH }}>
          {(Object.keys(CARD_ORDER_LABELS) as CardOrder[]).map((o) => (
            <MenuItem key={o} role="menuitemradio" checked={o === order} onPick={pick(() => onOrder(o))}>
              <span>{CARD_ORDER_LABELS[o]}</span>
              {o === order && <Check size={16} aria-hidden />}
            </MenuItem>
          ))}
          <ColumnMoveItems moves={moves} pick={pick} />
        </ul>
      )}
    </div>
  );
}

function GroupHead({ group }: { group: MaterialGroup<BoardCard> }) {
  const n = group.cards.length;
  return (
    <div className="mat-group-head">
      <span className="mat-swatch" aria-hidden />
      {group.code && <b>{group.code}</b>}
      <span className="mat-title">{group.title}</span>
      <span className="mat-count" aria-label={`${n} ${n === 1 ? "trabajo" : "trabajos"}`}>
        {n}
      </span>
    </div>
  );
}

function GroupView({
  group,
  grouped,
  compact,
  cardContext,
}: {
  group: MaterialGroup<BoardCard>;
  grouped: boolean;
  compact: boolean;
  cardContext: (card: BoardCard) => CardContext;
}) {
  return (
    <div
      className={grouped ? "mat-group" : "mat-all"}
      data-none={grouped && !group.color ? "true" : undefined}
      style={group.color ? { ["--mat" as string]: group.color } : undefined}
    >
      {grouped && <GroupHead group={group} />}
      {group.cards.map((card) => (
        <CardView key={card.id} card={card} compact={compact} ctx={cardContext(card)} />
      ))}
    </div>
  );
}

export function Column({
  col,
  step,
  compact,
  grouped,
  isOwner,
  dragging,
  over,
  onDragOver,
  onDrop,
  cardContext,
  order,
  onOrder,
  moves,
}: ColumnProps) {
  const cards = sortCards(col.cards, order);
  const groups: MaterialGroup<BoardCard>[] = grouped
    ? groupByMaterial(cards)
    : [{ key: "all", code: null, title: "", color: null, cards }];
  return (
    <section
      className="column"
      data-drop={dragging && over ? dropVerdict(dragging, col.status, isOwner) : undefined}
      onDragOver={(e) => {
        if (!dragging) return;
        e.preventDefault();
        onDragOver();
      }}
      onDrop={(e) => {
        e.preventDefault();
        onDrop();
      }}
      aria-label={col.label}
      style={{ ["--col" as string]: columnColor(col) }}
    >
      <div className="column-head">
        <span className="column-dot" />
        <h2>{col.label}</h2>
        {step >= 0 && <span className="column-step">Paso {step + 1}</span>}
        <span className="column-count">{col.cards.length}</span>
        <ColumnMenu label={col.label} order={order} onOrder={onOrder} moves={moves} />
      </div>
      <div className="cards">
        {col.cards.length === 0 && (
          <div className="empty">
            <FileText size={18} aria-hidden />
            Sin órdenes
          </div>
        )}
        {/* D-110: con "Agrupar por opción", los trabajos de la misma tela van uno abajo del otro bajo su color. */}
        {groups.map((group) => (
          <GroupView
            key={group.key}
            group={group}
            grouped={grouped}
            compact={compact}
            cardContext={cardContext}
          />
        ))}
      </div>
    </section>
  );
}
