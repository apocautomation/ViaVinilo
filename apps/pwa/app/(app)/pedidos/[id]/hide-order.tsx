"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { api, ApiError } from "../../../session";

/**
 * D-190: el cliente borra de su app un pedido que ya retiró. Solo deja de verlo él: en Via Vinilo
 * el pedido sigue guardado.
 */
export function HideOrder({ id, num, onHidden }: { id: string; num: string; onHidden: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function hide() {
    setBusy(true);
    setError("");
    try {
      await api(`/app/jobs/${encodeURIComponent(id)}/hide`, { method: "POST" });
      onHidden();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "No pudimos borrarlo. Probá de nuevo.");
      setBusy(false);
    }
  }

  if (!confirming) {
    return (
      <button className="btn btn-ghost btn-block" style={{ color: "var(--color-danger)" }} onClick={() => setConfirming(true)}>
        <Trash2 size={18} /> Borrar de mis pedidos
      </button>
    );
  }
  return (
    <section className="card card-pad" style={{ display: "grid", gap: 12 }}>
      <strong>¿Borrás el pedido {num} de tu lista?</strong>
      <span className="muted">Deja de aparecer en la app. Si después necesitás algo de este pedido, escribinos por el chat.</span>
      <button className="btn btn-danger btn-block" disabled={busy} onClick={() => void hide()}>
        {busy ? "Borrando…" : "Sí, borrarlo"}
      </button>
      <button className="btn btn-ghost btn-block" disabled={busy} onClick={() => setConfirming(false)}>
        No, lo dejo
      </button>
      {error && <p className="muted center" style={{ color: "var(--color-danger)", margin: 0 }}>{error}</p>}
    </section>
  );
}
