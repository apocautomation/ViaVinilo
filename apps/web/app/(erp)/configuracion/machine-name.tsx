"use client";

import { useState, type FormEvent } from "react";

/**
 * Nombre de una máquina que el dueño puede cambiar en el lugar (D-155).
 * `onRename` guarda; si falla (por ejemplo, nombre repetido), la fila sigue en edición.
 */
export function MachineName({ name, onRename }: { name: string; onRename: (next: string) => Promise<boolean> }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (draft === null) {
    return (
      <span className="row" style={{ gap: 8 }}>
        <span className="cell-title">{name}</span>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDraft(name)}>
          Editar nombre
        </button>
      </span>
    );
  }

  const clean = draft.trim();
  async function save(e: FormEvent) {
    e.preventDefault();
    if (clean === name) return setDraft(null);
    setSaving(true);
    const ok = await onRename(clean);
    setSaving(false);
    if (ok) setDraft(null);
  }

  return (
    <form className="row" style={{ gap: 8 }} onSubmit={(e) => void save(e)}>
      <input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && setDraft(null)}
        aria-label={`Nombre nuevo de ${name}`}
        minLength={2}
        maxLength={60}
        required
        autoFocus
        style={{ width: 200 }}
      />
      <button className="btn btn-primary btn-sm" disabled={saving || clean.length < 2}>
        {saving ? "Guardando…" : "Guardar"}
      </button>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDraft(null)} disabled={saving}>
        Cancelar
      </button>
    </form>
  );
}
