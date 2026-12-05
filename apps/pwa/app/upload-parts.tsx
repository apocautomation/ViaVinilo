"use client";

import { useCallback, useEffect, useState } from "react";
import { Paperclip } from "lucide-react";
import { ACCEPT_ATTRIBUTE, formatBytes, help, PICKUP_BRANCHES, PICKUP_LABELS, URGENT_SURCHARGE_PERCENT, type PickupBranch, type SectorRef } from "@viavinilo/contracts";
import { SECTOR_OF } from "./services";
import { api, upload } from "./session";
import { fileSizeError, progressPercent, urgencyChoiceState, type AppUrgencyState, type MeasureDraft } from "./upload";

/**
 * Piezas comunes de "Mandar un archivo" del chat y de "Enviar trabajo" (D-062, D-087): servicio,
 * sucursal de retiro, archivo y barra de progreso.
 */

/** Tableros creados desde el ERP que no son un servicio de la Ayuda (D-064), por ejemplo TPU. */
export function useExtraBoards(): SectorRef[] {
  const [extra, setExtra] = useState<SectorRef[]>([]);
  useEffect(() => {
    const base = new Set<string>(Object.values(SECTOR_OF));
    api<SectorRef[]>("/app/sectors")
      .then((all) => setExtra(all.filter((x) => !base.has(x.code))))
      .catch(() => undefined);
  }, []);
  return extra;
}

/**
 * Sube `form` con barra de progreso, por defecto a `/app/chat/files`. Devuelve null si falló (el error
 * queda en `error`). `file` es el archivo del formulario, si tiene, para controlar el tamaño antes.
 */
export function useUpload<T>(path = "/app/chat/files") {
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");

  async function send(file: File | null, form: FormData): Promise<T | null> {
    const tooBig = file ? fileSizeError(file) : null;
    if (tooBig) {
      setError(tooBig);
      return null;
    }
    setError("");
    setProgress(0);
    try {
      return await upload<T>(path, form, setProgress);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pudimos subir el archivo.");
      return null;
    } finally {
      setProgress(null);
    }
  }

  return { progress, error, send };
}

export function ServiceChoices({ value, onChange, extra }: { value: string | null; onChange: (id: string) => void; extra: SectorRef[] }) {
  return (
    <div className="choices">
      {help.SERVICES.map((s) => (
        <button type="button" key={s.id} className="choice" aria-pressed={value === s.id} onClick={() => onChange(s.id)}>
          {s.name}
        </button>
      ))}
      {extra.map((x) => (
        <button type="button" key={x.code} className="choice" aria-pressed={value === `sector:${x.code}`} onClick={() => onChange(`sector:${x.code}`)}>
          {x.name}
        </button>
      ))}
    </div>
  );
}

/** Sucursal donde lo retira (D-083), con su dirección. */
export function BranchChoices({ selected, onPick }: { selected: PickupBranch | null; onPick: (branch: PickupBranch) => void }) {
  return (
    <div className="choices">
      {PICKUP_BRANCHES.map((b) => {
        const info = help.BRANCHES.find((x) => x.id === b);
        return (
          <button type="button" key={b} className="choice" aria-pressed={selected === b} onClick={() => onPick(b)}>
            {info?.name ?? PICKUP_LABELS[b]}
            <small className="muted" style={{ display: "block", fontWeight: 400 }}>
              {info?.address}
            </small>
          </button>
        );
      })}
    </div>
  );
}

export function FileDrop({ file, prompt, onChange }: { file: File | null; prompt: string; onChange: (file: File | null) => void }) {
  return (
    <label className="drop">
      <Paperclip size={24} />
      <strong>{file ? file.name : prompt}</strong>
      <span>{file ? formatBytes(file.size) : "PDF, PNG, JPG, TIF, AI, EPS, PSD, CDR o ZIP · hasta 150 MB"}</span>
      <input type="file" hidden accept={ACCEPT_ATTRIBUTE} onChange={(e) => onChange(e.target.files?.[0] ?? null)} />
    </label>
  );
}

export function UploadProgress({ progress }: { progress: number | null }) {
  if (progress === null) return null;
  const percent = progressPercent(progress);
  return (
    <div className="progress" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
      <span style={{ width: `${percent}%` }} />
    </div>
  );
}

/**
 * Consulta si hay cupo y horario para pedir el servicio de urgencia (D-151) en el sector elegido (D-153).
 * Sin sector todavía no hay nada que consultar.
 */
export function useUrgencyAvailability(sectorCode: string | null | undefined, enabled = true) {
  const [availability, setAvailability] = useState<AppUrgencyState | null>(null);
  const refresh = useCallback(() => {
    if (!sectorCode) {
      setAvailability(null);
      return;
    }
    api<AppUrgencyState>(`/app/urgency?sector=${encodeURIComponent(sectorCode)}`)
      .then(setAvailability)
      .catch(() =>
        setAvailability({
          available: false,
          reason: "disabled",
          leftMeters: 0,
          hoursLabel: null,
          message: "No pudimos consultar el cupo de urgencia. Probá de nuevo o mandalo como Normal.",
        }),
      );
  }, [sectorCode]);

  useEffect(() => {
    if (enabled) refresh();
  }, [enabled, refresh]);

  return { availability, refresh };
}

/** Campos numéricos de medida y copias compartidos por Enviar trabajo y el clip del Chat (D-087, D-151). */
export function MeasureFields({ value, onChange }: { value: MeasureDraft; onChange: (next: MeasureDraft) => void }) {
  return (
    <div className="compose-measure">
      <label className="field">
        Ancho
        <input
          inputMode="decimal"
          value={value.width}
          onChange={(e) => onChange({ ...value, width: e.target.value.replace(/[^\d.,]/g, "") })}
          placeholder="58"
          required
        />
      </label>
      <span aria-hidden>×</span>
      <label className="field">
        Alto / largo
        <input
          inputMode="decimal"
          value={value.height}
          onChange={(e) => onChange({ ...value, height: e.target.value.replace(/[^\d.,]/g, "") })}
          placeholder="100"
          required
        />
      </label>
      <label className="field">
        Unidad
        <select value={value.unit} onChange={(e) => onChange({ ...value, unit: e.target.value as "cm" | "m" })}>
          <option value="cm">cm</option>
          <option value="m">metros</option>
        </select>
      </label>
      <label className="field">
        Copias
        <input
          inputMode="numeric"
          value={value.copies}
          onChange={(e) => onChange({ ...value, copies: e.target.value.replace(/\D/g, "") })}
          required
        />
      </label>
    </div>
  );
}

/** Selector Normal / Urgente con bloqueo automático si no hay cupo o es fuera de horario (D-148, D-151). */
export function UrgencyChoices({
  value,
  onChange,
  availability,
  requestedMeters,
}: {
  value: boolean;
  onChange: (urgent: boolean) => void;
  availability: AppUrgencyState | null;
  requestedMeters: number | null;
}) {
  const { blocked, note } = urgencyChoiceState(availability, requestedMeters);

  useEffect(() => {
    if (value && blocked) onChange(false);
  }, [value, blocked, onChange]);

  return (
    <>
      <div className="choices">
        <button type="button" className="choice" aria-pressed={!value} onClick={() => onChange(false)}>
          Normal
          <small className="muted" style={{ display: "block", fontWeight: 400 }}>
            En los tiempos de siempre
          </small>
        </button>
        <button
          type="button"
          className="choice"
          aria-pressed={value && !blocked}
          disabled={blocked}
          onClick={() => !blocked && onChange(true)}
        >
          Urgente
          <small className="muted" style={{ display: "block", fontWeight: 400 }}>
            El precio lleva un {URGENT_SURCHARGE_PERCENT}% más
          </small>
        </button>
      </div>
      {note && (
        <p className="muted" style={{ margin: "6px 0 0", fontSize: 13 }}>
          {note}
        </p>
      )}
    </>
  );
}
