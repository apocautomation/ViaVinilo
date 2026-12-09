"use client";

import { useEffect, type RefObject } from "react";

/**
 * Cierra un menú o una ventanita abierta al tocar afuera o con Escape. `onMove`: también si se mueve la
 * pantalla o el tablero, para lo que está fijo a la pantalla y quedaría suelto.
 */
export function useDismiss(open: boolean, root: RefObject<HTMLElement | null>, close: () => void, { onMove = false } = {}) {
  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => !root.current?.contains(e.target as Node) && close();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", outside);
    document.addEventListener("keydown", esc);
    if (onMove) {
      window.addEventListener("resize", close);
      document.addEventListener("scroll", close, true);
    }
    return () => {
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("keydown", esc);
      window.removeEventListener("resize", close);
      document.removeEventListener("scroll", close, true);
    };
  }, [open, root, close, onMove]);
}
