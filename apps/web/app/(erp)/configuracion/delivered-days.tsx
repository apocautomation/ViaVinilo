"use client";

import { useEffect, useState, type FormEvent } from "react";
import { DEFAULT_DELIVERED_DAYS, MAX_DELIVERED_DAYS, type DeliveredDaysSetting } from "@viavinilo/contracts";
import { api } from "../../lib/api";
import { errorText } from "../hooks";

/**
 * D-184: cuántos días se siguen viendo los pedidos entregados en la columna Entregados del tablero y,
 * al buscar un cliente, en Trabajos por cliente.
 */
export function DeliveredDaysPanel() {
  const [draft, setDraft] = useState(String(DEFAULT_DELIVERED_DAYS));
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api<DeliveredDaysSetting>("/settings/delivered-days")
      .then((s) => setDraft(String(s.days)))
      .catch((e: unknown) => setError(errorText(e)));
  }, []);

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const saved = await api<DeliveredDaysSetting>("/settings/delivered-days", { method: "PUT", body: JSON.stringify({ days: Number(draft) }) });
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
        <h2>Historial de entregados</h2>
      </div>
      <form className="panel-body form-grid" onSubmit={(e) => void save(e)}>
        <label className="field">
          Días que se siguen viendo los entregados
          <input type="number" min={1} max={MAX_DELIVERED_DAYS} step={1} required value={draft} onChange={(e) => setDraft(e.target.value)} />
        </label>
        <p className="muted field-wide" style={{ margin: 0 }}>
          Es lo que muestra la columna Entregados de cada tablero y, cuando buscás un cliente, Trabajos por cliente. Con 1 día se ve solo lo entregado hoy. Como mucho, {MAX_DELIVERED_DAYS} días.
        </p>
        {notice && <div className="notice field-wide">{notice}</div>}
        {error && <p className="error field-wide">{error}</p>}
        <div className="field-wide form-actions">
          <button className="btn btn-primary" disabled={saving}>
            {saving ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </form>
    </section>
  );
}
