"use client";

import { useEffect, useState } from "react";
import {
  FILE_CHECK_NOTICE_INFO,
  FILE_CHECK_NOTICE_KINDS,
  fileCheckNoticeText,
  NOTICE_CHANNEL_LABELS,
  NOTICE_CHANNELS,
  type FileCheckNotices,
  type NoticeChannel,
} from "@viavinilo/contracts";
import { api } from "../../lib/api";
import { errorText } from "../hooks";

/** Pedido de ejemplo para mostrar cómo le llega cada mensaje al cliente. */
const SAMPLE = { number: 123, sector: { code: "DTF", name: "DTF Textil" }, description: "58 x 100 cm" };
const SAMPLE_DETAIL = "Resolución baja. Para 58 × 100 cm da 66 dpi; el mínimo es 250";

/**
 * D-141: los tres mensajes al cliente apenas se controla el archivo que mandó. Cada uno se prende o apaga
 * por separado y, al prenderlo, avisa los archivos que lleguen desde ese momento. Cada uno va por la app,
 * por mail o por los dos (D-146), aunque los avisos de estado estén apagados.
 */
export function FileCheckNoticesPanel() {
  const [enabled, setEnabled] = useState<FileCheckNotices | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api<FileCheckNotices>("/settings/file-check-notices")
      .then(setEnabled)
      .catch((e: unknown) => setError(errorText(e)));
  }, []);

  async function save(next: FileCheckNotices) {
    setError("");
    // Mientras guarda no se puede tocar otro: si no, el segundo cambio pisaba el primero.
    setSaving(true);
    try {
      setEnabled(
        await api<FileCheckNotices>("/settings/file-check-notices", {
          method: "PUT",
          body: JSON.stringify(next),
        }),
      );
    } catch (e) {
      setError(errorText(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Mensajes al recibir el archivo</h2>
      </div>
      <div className="panel-body">
        <p className="muted">
          Apenas se controla el archivo de un pedido, el cliente recibe uno de estos mensajes. Prendé los que
          quieras y elegí por dónde le llega cada uno: cada uno vale para los archivos que lleguen desde ese
          momento.
        </p>
        {error && <p className="error">{error}</p>}
        {FILE_CHECK_NOTICE_KINDS.map((kind) => (
          <div key={kind} className="notice-option">
            <div className="notice-option-head">
              <label className="check">
                <input
                  type="checkbox"
                  checked={enabled?.[kind] ?? false}
                  disabled={!enabled || saving}
                  onChange={() => enabled && void save({ ...enabled, [kind]: !enabled[kind] })}
                />
                <b>{FILE_CHECK_NOTICE_INFO[kind].label}</b>
              </label>
              <select
                aria-label={`Por dónde va: ${FILE_CHECK_NOTICE_INFO[kind].label}`}
                value={enabled?.channels[kind] ?? "app"}
                disabled={!enabled || saving}
                onChange={(e) =>
                  enabled &&
                  void save({
                    ...enabled,
                    channels: { ...enabled.channels, [kind]: e.target.value as NoticeChannel },
                  })
                }
              >
                {NOTICE_CHANNELS.map((c) => (
                  <option key={c} value={c}>
                    {NOTICE_CHANNEL_LABELS[c]}
                  </option>
                ))}
              </select>
            </div>
            <p className="muted">{FILE_CHECK_NOTICE_INFO[kind].when}</p>
            <blockquote className="notice-sample">
              {fileCheckNoticeText(kind, [SAMPLE], { firstName: "Ana", detail: SAMPLE_DETAIL }).text}
            </blockquote>
          </div>
        ))}
      </div>
    </section>
  );
}
