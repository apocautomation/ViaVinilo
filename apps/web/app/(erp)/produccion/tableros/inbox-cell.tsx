"use client";

import { useState, type FormEvent } from "react";
import { api } from "../../../lib/api";
import { errorText } from "../../hooks";

export interface SectorInbox {
  id: string;
  name: string;
  inboxEmail: string | null;
  /** Por qué no se está leyendo la casilla, o null si anda bien. */
  inboxError: string | null;
}

/** Casilla de mail de un tablero (D-207): muestra si se está leyendo y deja ponerla, cambiarla o sacarla. */
export function InboxCell({ sector, onSaved }: { sector: SectorInbox; onSaved: () => Promise<void> }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api(`/sectors/${sector.id}`, { method: "PATCH", body: JSON.stringify({ inboxEmail: draft }) });
      await onSaved();
      setDraft(null);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  function cancel() {
    setDraft(null);
    setError("");
  }

  if (draft === null) {
    return (
      <div className="inbox-cell">
        <span>
          {sector.inboxEmail ?? <span className="muted">Sin casilla</span>}{" "}
          <button className="btn btn-ghost btn-sm" aria-label={`${sector.inboxEmail ? "Cambiar" : "Poner"} la casilla de ${sector.name}`} onClick={() => setDraft(sector.inboxEmail ?? "")}>
            {sector.inboxEmail ? "Cambiar" : "Poner casilla"}
          </button>
        </span>
        {sector.inboxEmail && sector.inboxError && <small className="error">No se está leyendo: {sector.inboxError}</small>}
      </div>
    );
  }

  return (
    <form className="inbox-cell" onSubmit={(e) => void save(e)}>
      <div className="field">
        <input type="email" aria-label={`Casilla de ${sector.name}`} autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="cortes@viavinilo.com" />
      </div>
      <small className="muted">
        {draft.trim() ? "Se empieza a leer en un minuto: los mails que lleguen después crean pedidos en este tablero. Los anteriores no se traen." : "Vacía: el tablero deja de recibir pedidos por mail."}
      </small>
      {error && <small className="error">{error}</small>}
      <span>
        <button className="btn btn-primary btn-sm" disabled={saving}>
          {saving ? "Guardando…" : "Guardar"}
        </button>{" "}
        <button type="button" className="btn btn-ghost btn-sm" disabled={saving} onClick={cancel}>
          Cancelar
        </button>
      </span>
    </form>
  );
}
