"use client";

import { useEffect, useState, type FormEvent } from "react";
import { DEFAULT_URGENCY_QUOTA, formatMeters, type UrgencyQuotaSetting } from "@viavinilo/contracts";
import { api } from "../../lib/api";
import { errorText } from "../hooks";

/** Cupo de un tablero (D-153): `own` es el suyo; null = usa el general. */
interface BoardQuota {
  code: string;
  name: string;
  own: number | null;
  maxMeters: number;
  usedMeters: number;
}

interface UrgencyQuotaResponse extends UrgencyQuotaSetting {
  hoursLabel: string | null;
  boards: BoardQuota[];
}

function toQuotaForm(data: UrgencyQuotaSetting): UrgencyQuotaSetting {
  return {
    maxMeters: data.maxMeters,
    weekdayFrom: data.weekdayFrom,
    weekdayTo: data.weekdayTo,
    saturdayEnabled: data.saturdayEnabled,
    saturdayFrom: data.saturdayFrom,
    saturdayTo: data.saturdayTo,
    bySector: data.bySector,
  };
}

/** Lo que se escribió en cada sector; vacío = usa el general. */
const sectorDrafts = (boards: BoardQuota[]): Record<string, string> =>
  Object.fromEntries(boards.map((b) => [b.code, b.own === null ? "" : String(b.own)]));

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

const usageLabel = (b: Pick<BoardQuota, "maxMeters" | "usedMeters">) =>
  b.maxMeters > 0
    ? `${formatMeters(b.usedMeters)} de ${formatMeters(b.maxMeters)} m en curso`
    : "Bloqueado (cupo en 0)";

/** D-153: una fila por tablero con su cupo. Vacío usa el general. */
function BoardQuotaFields({
  boards,
  drafts,
  general,
  onChange,
}: {
  boards: BoardQuota[];
  drafts: Record<string, string>;
  general: string;
  onChange: (code: string, value: string) => void;
}) {
  if (boards.length === 0) return null;
  return (
    <div className="field-wide">
      <p style={{ margin: "0 0 6px", fontWeight: 600 }}>Cupo de cada sector (metros)</p>
      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Sector</th>
              <th>Cupo</th>
              <th>Ahora</th>
            </tr>
          </thead>
          <tbody>
            {boards.map((b) => (
              <tr key={b.code}>
                <td>{b.name}</td>
                <td>
                  <input
                    type="number"
                    min={0}
                    max={10000}
                    step="0.5"
                    value={drafts[b.code] ?? ""}
                    placeholder={`General: ${general || "0"}`}
                    aria-label={`Cupo de urgencia de ${b.name}`}
                    onChange={(e) => onChange(b.code, e.target.value)}
                    style={{ width: 130 }}
                  />
                </td>
                <td className="muted">{usageLabel(b)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <small className="muted">
        Un sector sin número usa el cupo general. En 0 ese sector no toma urgencias.
      </small>
    </div>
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
 * Cupo de urgencia en metros en curso, uno por sector con el general como respaldo (D-151, D-153), y
 * ventana horaria opcional. Va dentro de Configuración → Tableros y máquinas (sin pestaña aparte).
 */
export function UrgencyQuotaPanel() {
  const [form, setForm] = useState<UrgencyQuotaSetting>(DEFAULT_URGENCY_QUOTA);
  const [metersDraft, setMetersDraft] = useState(String(DEFAULT_URGENCY_QUOTA.maxMeters));
  const [boards, setBoards] = useState<BoardQuota[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  function applyResponse(data: UrgencyQuotaResponse) {
    setForm(toQuotaForm(data));
    setMetersDraft(String(data.maxMeters));
    setBoards(data.boards);
    setDrafts(sectorDrafts(data.boards));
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
      const bySector = Object.fromEntries(
        Object.entries(drafts)
          .filter(([, v]) => v.trim() !== "")
          .map(([code, v]) => [code, Number(v)]),
      );
      const payload: UrgencyQuotaSetting = { ...form, maxMeters: Number(metersDraft), bySector };
      applyResponse(
        await api<UrgencyQuotaResponse>("/settings/urgency-quota", {
          method: "PUT",
          body: JSON.stringify(payload),
        }),
      );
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
      </div>
      <form className="panel-body form-grid" onSubmit={(e) => void save(e)}>
        <label className="field field-wide">
          Cupo general en curso (metros)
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
            Lo usan los sectores que no tienen cupo propio. Se cuenta en metros lineales (alto/largo ×
            copias), por sector, y se libera cuando el pedido pasa a Listo para retirar, Entregado o
            Cancelado.
          </small>
        </label>
        <BoardQuotaFields
          boards={boards}
          drafts={drafts}
          general={metersDraft}
          onChange={(code, value) => setDrafts((prev) => ({ ...prev, [code]: value }))}
        />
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
          Opcional: dejá el horario vacío para permitir urgencias a cualquier hora. En el ERP el equipo
          siempre puede marcar un pedido como urgente mientras alcance el cupo en metros.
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
