"use client";

import { useEffect, useState } from "react";

/**
 * Orden de las tarjetas de cada columna (D-130). El tablero llega con los más viejos arriba (se trabaja
 * por orden de llegada); desde el menú ⋮ de la columna se puede poner los más nuevos arriba. Se
 * recuerda por columna en el navegador.
 */
export type CardOrder = "oldest-first" | "newest-first";

export const CARD_ORDER_LABELS: Record<CardOrder, string> = {
  "oldest-first": "Más nuevos abajo",
  "newest-first": "Más nuevos arriba",
};

/** D-148: los urgentes van siempre primero; después, por fecha según el orden elegido. */
export function sortCards<T extends { createdAt: string; urgent?: boolean }>(
  cards: readonly T[],
  order: CardOrder,
): T[] {
  const sign = order === "newest-first" ? -1 : 1;
  return [...cards].sort(
    (a, b) =>
      Number(b.urgent ?? false) - Number(a.urgent ?? false) ||
      sign * (Date.parse(a.createdAt) - Date.parse(b.createdAt)),
  );
}

/** Un objeto guardado en el navegador, sin confiar en su forma: se quedan solo los valores válidos. */
function parseStoredRecord<V>(raw: string | null, isValue: (v: unknown) => v is V): Record<string, V> {
  let value: unknown;
  try {
    value = JSON.parse(raw ?? "{}");
  } catch {
    return {};
  }
  if (!value || typeof value !== "object") return {};
  return Object.fromEntries(Object.entries(value).filter((e): e is [string, V] => isValue(e[1])));
}

/** Un objeto por clave en localStorage. Sin almacenamiento (modo privado), queda en memoria. */
function useStoredRecord<V>(key: string, isValue: (v: unknown) => v is V) {
  const [record, setRecord] = useState<Record<string, V>>({});
  useEffect(() => {
    try {
      setRecord(parseStoredRecord(localStorage.getItem(key), isValue));
    } catch {
      /* sin almacenamiento */
    }
  }, [key, isValue]);
  const save = (next: Record<string, V>) => {
    setRecord(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* sin almacenamiento */
    }
  };
  return [record, save] as const;
}

const isCardOrder = (v: unknown): v is CardOrder => v === "oldest-first" || v === "newest-first";

export const parseOrders = (raw: string | null) => parseStoredRecord(raw, isCardOrder);

/** El orden de las tarjetas se recuerda por columna, igual en todos los tableros (D-130). */
export function useColumnOrders() {
  const [orders, save] = useStoredRecord("vv.board.order", isCardOrder);
  return {
    orderOf: (column: string): CardOrder => orders[column] ?? "oldest-first",
    setOrder: (column: string, order: CardOrder) => save({ ...orders, [column]: order }),
  };
}

/**
 * D-169: cada usuario puede correr una columna para adelante o para atrás desde el menú ⋮. Se guarda en
 * el navegador por tablero, como el orden de las tarjetas. Los pasos siguen siendo los mismos: solo
 * cambia dónde se ve la columna.
 */
export type ColumnPositions = Record<string, string[]>;

/** Las columnas en el orden guardado. Una que no estaba guardada (un paso nuevo) queda en su lugar de siempre. */
export function arrangeColumns<T extends { key: string }>(columns: readonly T[], saved: readonly string[] | undefined): T[] {
  if (!saved?.length) return [...columns];
  const rank = new Map(saved.map((key, i) => [key, i]));
  const result = columns.filter((c) => rank.has(c.key)).sort((a, b) => rank.get(a.key)! - rank.get(b.key)!);
  columns.forEach((c, i) => {
    if (!rank.has(c.key)) result.splice(Math.min(i, result.length), 0, c);
  });
  return result;
}

/** Corre una columna un lugar; en el borde queda igual. */
export function moveColumn(keys: readonly string[], key: string, step: -1 | 1): string[] {
  const next = [...keys];
  const i = next.indexOf(key);
  const j = i + step;
  if (i === -1 || j < 0 || j >= next.length) return next;
  [next[i], next[j]] = [next[j]!, next[i]!];
  return next;
}

const isKeyList = (v: unknown): v is string[] => Array.isArray(v) && v.every((k) => typeof k === "string");

export const parsePositions = (raw: string | null): ColumnPositions => parseStoredRecord(raw, isKeyList);

/** D-169: correr la columna un lugar (null en el borde) o volver al orden de los pasos (null si ya está). */
export interface ColumnMoves {
  left: (() => void) | null;
  right: (() => void) | null;
  reset: (() => void) | null;
}

/** Las columnas de un tablero en el orden que eligió el usuario, y cómo mover cada una. */
export function useColumnPositions<T extends { key: string }>(board: string, columns: readonly T[]) {
  const [positions, save] = useStoredRecord("vv.board.positions", isKeyList);
  const shown = arrangeColumns(columns, positions[board]);
  const keys = shown.map((c) => c.key);
  const saveBoard = (next: string[] | null) => {
    const all = { ...positions };
    if (next) all[board] = next;
    else delete all[board];
    save(all);
  };
  const reset = positions[board]?.length ? () => saveBoard(null) : null;
  const movesFor = (key: string): ColumnMoves => {
    const i = keys.indexOf(key);
    return {
      left: i > 0 ? () => saveBoard(moveColumn(keys, key, -1)) : null,
      right: i !== -1 && i < keys.length - 1 ? () => saveBoard(moveColumn(keys, key, 1)) : null,
      reset,
    };
  };
  return { shown, movesFor };
}
