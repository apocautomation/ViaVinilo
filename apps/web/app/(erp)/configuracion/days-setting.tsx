"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { api } from "../../lib/api";
import { errorText } from "../hooks";

/** Panel de Configuración para un plazo en días: lo lee y lo guarda en `path` como `{ days }`. */
export function DaysSettingPanel({ title, label, path, min, max, children }: {
  title: string;
  label: string;
  path: string;
  min: number;
  max: number;
  /** Qué cambia con ese número. */
  children: ReactNode;
}) {
  // Vacío hasta que responde la API: no se puede guardar un plazo que nadie eligió.
  const [draft, setDraft] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ days: number }>(path)
      .then((s) => {
        setDraft(String(s.days));
        setLoaded(true);
      })
      .catch((e: unknown) => setError(errorText(e)));
  }, [path]);

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const saved = await api<{ days: number }>(path, { method: "PUT", body: JSON.stringify({ days: Number(draft) }) });
      setDraft(String(saved.days));
      setNotice("Guardado.");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>{title}</h2>
      </div>
      <form className="panel-body form-grid" onSubmit={(e) => void save(e)}>
        <label className="field">
          {label}
          <input type="number" min={min} max={max} step={1} required disabled={!loaded} value={draft} onChange={(e) => setDraft(e.target.value)} />
        </label>
        <p className="muted field-wide" style={{ margin: 0 }}>
          {children}
        </p>
        {notice && <div className="notice field-wide">{notice}</div>}
        {error && <p className="error field-wide">{error}</p>}
        <div className="field-wide form-actions">
          <button className="btn btn-primary" disabled={saving || !loaded}>
            {saving ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </form>
    </section>
  );
}
