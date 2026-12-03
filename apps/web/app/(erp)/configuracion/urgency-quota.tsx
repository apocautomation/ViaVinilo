"use client";

import { useEffect, useState, type FormEvent } from "react";
import { DEFAULT_URGENCY_QUOTA, formatMeters, type UrgencyQuotaSetting } from "@viavinilo/contracts";
import { api } from "../../lib/api";
import { errorText } from "../hooks";

interface UrgencyQuotaResponse extends UrgencyQuotaSetting {
  usedMeters: number;
  leftMeters: number;
  hoursLabel: string | null;
}

function toQuotaForm(data: UrgencyQuotaSetting): UrgencyQuotaSetting {
  return {
    maxMeters: data.maxMeters,
    weekdayFrom: data.weekdayFrom,
    weekdayTo: data.weekdayTo,
    saturdayEnabled: data.saturdayEnabled,
    saturdayFrom: data.saturdayFrom,
    saturdayTo: data.saturdayTo,
  };
}

function applyWeekdayChange(
  prev: UrgencyQuotaSetting,
  field: "weekdayFrom" | "weekdayTo",
  value: string,
): UrgencyQuotaSetting {
  const next = { ...prev, [field]: value || null };
  if (!next.weekdayFrom && !next.weekdayTo) {
    return { ...next, saturdayEnabled: false, saturdayFrom: null, saturdayTo: null };
  }
  return next;
}

function QuotaHeader({ maxMeters, usedMeters }: { maxMeters: number; usedMeters: number | null }) {
  if (usedMeters === null) return null;
  const label =
    maxMeters > 0
      ? `En curso ahora: ${formatMeters(usedMeters)} de ${formatMeters(maxMeters)} m`
      : "Bloqueado (cupo en 0)";
  return (
    <span className="muted" style={{ fontSize: 13 }}>
      {label}
    </span>
  );
}

function SaturdayHoursFields({
  form,
  onChange,
}: {
  form: UrgencyQuotaSetting;
  onChange: (next: UrgencyQuotaSetting) => void;
}) {
  if (!form.weekdayFrom && !form.weekdayTo) return null;
  return (
    <>
      <label className="check field-wide">
        <input
          type="checkbox"
          checked={form.saturdayEnabled}
          onChange={(e) =>
            onChange({
              ...form,
              saturdayEnabled: e.target.checked,
              ...(e.target.checked ? {} : { saturdayFrom: null, saturdayTo: null }),
            })
          }
        />
        Habilitar pedidos urgentes los sábados
      </label>
      {form.saturdayEnabled && (
        <>
          <label className="field">
            Sábados desde
            <input
              type="time"
              value={form.saturdayFrom ?? ""}
              onChange={(e) => onChange({ ...form, saturdayFrom: e.target.value || null })}
              required
            />
          </label>
          <label className="field">
            Sábados hasta
            <input
              type="time"
              value={form.saturdayTo ?? ""}
              onChange={(e) => onChange({ ...form, saturdayTo: e.target.value || null })}
              required
            />
          </label>
        </>
      )}
    </>
  );
}

/**
 * Cupo global de urgencia en metros en curso y ventana horaria opcional (D-151).
 * Va dentro de Configuración → Tableros y máquinas (sin pestaña aparte).
 */
export function UrgencyQuotaPanel() {
  const [form, setForm] = useState<UrgencyQuotaSetting>(DEFAULT_URGENCY_QUOTA);
  const [metersDraft, setMetersDraft] = useState(String(DEFAULT_URGENCY_QUOTA.maxMeters));
  const [usedMeters, setUsedMeters] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  function applyResponse(data: UrgencyQuotaResponse) {
    setForm(toQuotaForm(data));
    setMetersDraft(String(data.maxMeters));
    setUsedMeters(data.usedMeters);
  }

  useEffect(() => {
    api<UrgencyQuotaResponse>("/settings/urgency-quota")
      .then(applyResponse)
      .catch((e: unknown) => setError(errorText(e)));
  }, []);

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const payload: UrgencyQuotaSetting = { ...form, maxMeters: Number(metersDraft) };
      applyResponse(await api<UrgencyQuotaResponse>("/settings/urgency-quota", { method: "PUT", body: JSON.stringify(payload) }));
      setNotice("Cupo de urgencia guardado.");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Cupo de urgencia</h2>
        <QuotaHeader maxMeters={form.maxMeters} usedMeters={usedMeters} />
      </div>
      <form className="panel-body form-grid" onSubmit={(e) => void save(e)}>
        <label className="field field-wide">
          Cupo global en curso (metros)
          <input
            type="number"
            min={0}
            max={10000}
            step="0.5"
            value={metersDraft}
            onChange={(e) => setMetersDraft(e.target.value)}
            required
          />
          <small className="muted">
            En 0 queda bloqueado para clientes y equipo. Se cuenta en metros lineales (alto/largo × copias) y se libera
            cuando el pedido pasa a Listo para retirar, Entregado o Cancelado.
          </small>
        </label>
        <label className="field">
          Horario clientes · Lunes a viernes desde
          <input
            type="time"
            value={form.weekdayFrom ?? ""}
            onChange={(e) => setForm((prev) => applyWeekdayChange(prev, "weekdayFrom", e.target.value))}
          />
        </label>
        <label className="field">
          Horario clientes · Lunes a viernes hasta
          <input
            type="time"
            value={form.weekdayTo ?? ""}
            onChange={(e) => setForm((prev) => applyWeekdayChange(prev, "weekdayTo", e.target.value))}
          />
        </label>
        <p className="muted field-wide" style={{ margin: 0 }}>
          Opcional: dejá el horario vacío para permitir urgencias a cualquier hora. En el ERP el equipo siempre puede
          marcar un pedido como urgente mientras alcance el cupo en metros.
        </p>
        <SaturdayHoursFields form={form} onChange={setForm} />
        {notice && <div className="notice field-wide">{notice}</div>}
        {error && <p className="error field-wide">{error}</p>}
        <div className="field-wide form-actions">
          <button className="btn btn-primary" disabled={saving}>
            {saving ? "Guardando…" : "Guardar cupo"}
          </button>
        </div>
      </form>
    </section>
  );
}
