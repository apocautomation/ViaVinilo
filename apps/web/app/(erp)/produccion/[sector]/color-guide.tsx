"use client";

import { useCallback, useRef, useState } from "react";
import { CARD_COLORS } from "./card-colors";
import { useDismiss } from "./use-dismiss";

/** D-179: el «!» de la barra del tablero abre qué significa cada color de fondo de las tarjetas. */
export function ColorGuide() {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, root, close);
  return (
    <div ref={root} className="color-guide">
      <button
        type="button"
        className="color-guide-btn"
        aria-label="Qué significan los colores de las tarjetas"
        title="Qué significan los colores de las tarjetas"
        aria-expanded={open}
        aria-controls="color-guide-panel"
        onClick={() => setOpen(!open)}
      >
        !
      </button>
      {open && (
        <div id="color-guide-panel" role="dialog" aria-label="Colores de las tarjetas" className="color-guide-panel">
          <p className="color-guide-title">Color de fondo de las tarjetas</p>
          <ul>
            {CARD_COLORS.map((c) => (
              <li key={c.name}>
                <span className="color-swatch" data-destination={c.sample.destination} data-highlight={c.sample.highlight} aria-hidden />
                <span>
                  <b>{c.name}</b> {c.meaning}
                </span>
              </li>
            ))}
          </ul>
          <p className="color-guide-foot">La etiqueta con la flecha (→ Av. Chile) dice siempre dónde se entrega, aunque la tarjeta sea roja o verde.</p>
        </div>
      )}
    </div>
  );
}
