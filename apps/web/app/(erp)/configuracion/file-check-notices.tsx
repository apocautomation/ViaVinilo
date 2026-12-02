"use client";

import { useEffect, useState } from "react";
import { FILE_CHECK_NOTICE_INFO, FILE_CHECK_NOTICE_KINDS, fileCheckNoticeText, type FileCheckNoticeKind, type FileCheckNotices } from "@viavinilo/contracts";
import { api } from "../../lib/api";
import { errorText } from "../hooks";

/** Pedido de ejemplo para mostrar cómo le llega cada mensaje al cliente. */
const SAMPLE = { number: 123, sector: { code: "DTF", name: "DTF Textil" }, description: "58 x 100 cm" };
const SAMPLE_DETAIL = "Resolución baja. Para 58 × 100 cm da 66 dpi; el mínimo es 250";

/**
 * D-141: los tres mensajes al cliente apenas se controla el archivo que mandó. Cada uno se prende o apaga
 * por separado y, al prenderlo, avisa los archivos que lleguen desde ese momento. Van por el chat de la app
 * y por mail, aunque los avisos de estado estén apagados.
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

  async function toggle(kind: FileCheckNoticeKind) {
    if (!enabled) return;
    setError("");
    // Mientras guarda no se puede tocar otro: si no, el segundo cambio pisaba el primero.
    setSaving(true);
    try {
      setEnabled(await api<FileCheckNotices>("/settings/file-check-notices", { method: "PUT", body: JSON.stringify({ ...enabled, [kind]: !enabled[kind] }) }));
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
          Apenas se controla el archivo de un pedido, el cliente recibe uno de estos mensajes por el chat de la app y por mail.
          Prendé los que quieras: cada uno vale para los archivos que lleguen desde ese momento.
        </p>
        {error && <p className="error">{error}</p>}
        {FILE_CHECK_NOTICE_KINDS.map((kind) => (
          <div key={kind} className="notice-option">
            <label className="check">
              <input type="checkbox" checked={enabled?.[kind] ?? false} disabled={!enabled || saving} onChange={() => void toggle(kind)} />
              <b>{FILE_CHECK_NOTICE_INFO[kind].label}</b>
            </label>
            <p className="muted">{FILE_CHECK_NOTICE_INFO[kind].when}</p>
            <blockquote className="notice-sample">{fileCheckNoticeText(kind, [SAMPLE], { firstName: "Ana", detail: SAMPLE_DETAIL }).text}</blockquote>
          </div>
        ))}
      </div>
    </section>
  );
}
