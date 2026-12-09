export const MENU_WIDTH = 230;
const EDGE = 8;
const GAP = 6;

/** Dónde se abre el menú, en coordenadas de la pantalla: `top` si abre para abajo, `bottom` si para arriba. */
export type MenuPlace = { left: number; top: number } | { left: number; bottom: number };

/**
 * El menú ⋮ de la columna (D-169): alineado al borde derecho del botón y siempre adentro de la pantalla.
 * Fijo a la pantalla para que la columna o el tablero no lo recorten. Abre para abajo; si el botón está en
 * la mitad de abajo de la pantalla, para arriba.
 */
export function menuPosition(button: { top: number; right: number; bottom: number }, viewport: { width: number; height: number }): MenuPlace {
  const left = Math.max(EDGE, Math.min(button.right - MENU_WIDTH, viewport.width - MENU_WIDTH - EDGE));
  return button.bottom > viewport.height / 2 ? { left, bottom: viewport.height - button.top + GAP } : { left, top: button.bottom + GAP };
}
