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

/** Lo guardado en el navegador, sin confiar en su forma. */
export function parseOrders(raw: string | null): Record<string, CardOrder> {
  let value: unknown;
  try {
    value = JSON.parse(raw ?? "{}");
  } catch {
    return {};
  }
  if (!value || typeof value !== "object") return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      (e): e is [string, CardOrder] => e[1] === "oldest-first" || e[1] === "newest-first",
    ),
  );
}

const ORDER_KEY = "vv.board.order";

export function useColumnOrders() {
  const [orders, setOrders] = useState<Record<string, CardOrder>>({});
  useEffect(() => {
    try {
      setOrders(parseOrders(localStorage.getItem(ORDER_KEY)));
    } catch {
      /* sin almacenamiento: queda el orden de llegada */
    }
  }, []);
  const setOrder = (column: string, order: CardOrder) => {
    const next = { ...orders, [column]: order };
    setOrders(next);
    try {
      localStorage.setItem(ORDER_KEY, JSON.stringify(next));
    } catch {
      /* sin almacenamiento */
    }
  };
  const orderOf = (column: string): CardOrder => orders[column] ?? "oldest-first";
  return { orderOf, setOrder };
}
