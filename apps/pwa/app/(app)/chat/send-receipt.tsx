"use client";

import { useEffect, useState } from "react";
import type { AppOrder } from "@viavinilo/contracts";
import { progressPercent } from "../../upload";
import { FileDrop, UploadProgress, useUpload } from "../../upload-parts";
import { api } from "../../session";

/** Qué manda el cliente con el clip del chat (D-130). */
export type AttachKind = "job" | "receipt";

/** Primera pregunta del clip: un trabajo o un comprobante de pago (D-130). */
export function AttachKindChoice({ onPick }: { onPick: (kind: AttachKind) => void }) {
  return (
    <>
      <p className="sheet-label">¿Qué nos mandás?</p>
      <div className="choices">
        <button type="button" className="choice" onClick={() => onPick("job")}>
          Un trabajo
          <small className="muted" style={{ display: "block", fontWeight: 400 }}>
            Un archivo para imprimir
          </small>
        </button>
        <button type="button" className="choice" onClick={() => onPick("receipt")}>
          Un comprobante
          <small className="muted" style={{ display: "block", fontWeight: 400 }}>
            De una seña o un pago
          </small>
        </button>
      </div>
    </>
  );
}

/**
 * D-130: el comprobante de pago va con el clip, sin crear un pedido. El cliente dice de qué pedido es
 * (si tiene uno en curso) y el equipo lo ve marcado como "Comprobante recibido". Va dentro del
 * formulario de "Mandar un archivo", por eso no es un <form>.
 */
export function SendReceipt({ onSent }: { onSent: (notice: string) => void }) {
  const [orders, setOrders] = useState<AppOrder[]>([]);
  const [jobId, setJobId] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const { progress, error, send: sendFile } = useUpload<{ job: { label: string } | null }>();

  useEffect(() => {
    api<{ orders: AppOrder[] }>("/app/jobs")
      .then((r) => setOrders(r.orders.filter((o) => o.status !== "CANCELLED" && o.status !== "DELIVERED")))
      .catch(() => undefined);
  }, []);

  async function send() {
    if (!file) return;
    const form = new FormData();
    form.append("kind", "receipt");
    if (jobId) form.append("job", jobId);
    form.append("file", file);
    const r = await sendFile(file, form);
    if (r)
      onSent(
        `¡Gracias! Recibimos el comprobante${r.job ? ` del pedido ${r.job.label}` : ""}. Lo revisamos y te confirmamos.`,
      );
  }

  return (
    <>
      {orders.length > 0 && (
        <>
          <p className="sheet-label">¿De qué pedido es?</p>
          <div className="choices">
            {orders.map((o) => (
              <button
                type="button"
                key={o.id}
                className="choice"
                aria-pressed={jobId === o.id}
                onClick={() => setJobId(jobId === o.id ? null : o.id)}
              >
                {o.num}
                <small className="muted" style={{ display: "block", fontWeight: 400 }}>
                  {o.sector}
                </small>
              </button>
            ))}
          </div>
        </>
      )}
      <p className="sheet-label">El comprobante</p>
      <FileDrop file={file} prompt="Tocá para elegir la foto o el PDF" onChange={setFile} />
      {error && <p className="form-error">{error}</p>}
      <UploadProgress progress={progress} />
      <button
        type="button"
        className="btn btn-primary btn-block"
        disabled={!file || progress !== null}
        onClick={() => void send()}
      >
        {progress !== null ? `Subiendo… ${progressPercent(progress)}%` : "Mandar el comprobante"}
      </button>
    </>
  );
}
