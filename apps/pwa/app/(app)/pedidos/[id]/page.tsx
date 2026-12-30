"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AlertTriangle, Check, Clock, FileText, MessageCircle, PackageCheck, Pencil, RotateCcw, Upload, X } from "lucide-react";
import { AppBar, StatusPill } from "../../../components";
import { JOB_STATUS_LABELS, jobMeters, URGENT_TAG, type CustomerJobStatus, type AppOrder } from "@viavinilo/contracts";
import { ars, formatWhen } from "../../../data";
import { api, ApiError } from "../../../session";
import { UrgencyChoices, useUrgencyAvailability } from "../../../upload-parts";
import { CancelBlocked } from "./cancel-blocked";
import { EditOrder } from "./edit-order";
import { HideOrder } from "./hide-order";

/** Detalle de un pedido: estado, precio, cuándo está listo, historial y archivos (SPEC E1.5). */
export default function PedidoPage() {
  const { id } = useParams<{ id: string }>();
  const [o, setOrder] = useState<AppOrder | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "missing">("loading");
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState("");
  const [reordering, setReordering] = useState(false);
  const [measure, setMeasure] = useState("");
  const [note, setNote] = useState("");
  const [reorderUrgent, setReorderUrgent] = useState(false);
  const { availability: urgency, refresh: refreshUrgency } = useUrgencyAvailability(o?.sectorCode, reordering);
  const [sending, setSending] = useState(false);
  const [editing, setEditing] = useState(false);
  const [edited, setEdited] = useState("");

  async function reorder() {
    setSending(true);
    setCancelError("");
    try {
      await api(`/app/jobs/${encodeURIComponent(id)}/reorder`, {
        method: "POST",
        body: JSON.stringify({ measure: measure.trim() || undefined, note: note.trim() || undefined, urgent: reorderUrgent }),
      });
      setReordering(false);
      setReorderUrgent(false);
      setNote("");
      setOrder(await api<AppOrder>(`/app/jobs/${encodeURIComponent(id)}`));
    } catch (e) {
      setCancelError(e instanceof ApiError ? e.message : "No pudimos volver a pedirlo. Probá de nuevo.");
      if (reorderUrgent) {
        setReorderUrgent(false);
        refreshUrgency();
      }
    } finally {
      setSending(false);
    }
  }

  async function cancelOrder() {
    setCancelling(true);
    setCancelError("");
    try {
      await api(`/app/jobs/${encodeURIComponent(id)}/cancel`, { method: "POST" });
      // Si el dueño apagó "mostrar cancelados", el pedido ya no se puede abrir: se vuelve a la lista.
      const next = await api<AppOrder>(`/app/jobs/${encodeURIComponent(id)}`).catch(() => null);
      if (!next) return router.replace("/");
      setOrder(next);
      setCancelling(false);
      setConfirming(false);
    } catch (e) {
      setCancelError(e instanceof ApiError ? e.message : "No pudimos cancelar el pedido. Probá de nuevo.");
      setCancelling(false);
      setConfirming(false);
    }
  }
  useEffect(() => {
    const load = () =>
      api<AppOrder>(`/app/jobs/${encodeURIComponent(id)}`)
        .then((r) => (setOrder(r), setState("ok")))
        .catch(() => setState((s) => (s === "ok" ? "ok" : "missing")));
    void load();
    const timer = setInterval(() => document.visibilityState === "visible" && void load(), 30_000);
    return () => clearInterval(timer);
  }, [id]);

  if (state === "loading") {
    return (
      <>
        <AppBar title="Pedido" back />
        <main className="screen">
          <p className="muted center">Cargando…</p>
        </main>
      </>
    );
  }
  if (!o) {
    return (
      <>
        <AppBar title="Pedido" back />
        <main className="screen">
          <p className="muted center">No encontramos ese pedido.</p>
        </main>
      </>
    );
  }

  const error = o.status === "FILE_ERROR";
  /** D-166: en "Archivo con error" pero por algo que no es del archivo: no se le pide reenviarlo. */
  const hold = error && o.onHold !== null;
  const pos = o.steps.indexOf(o.status);
  const when = (s: CustomerJobStatus) => {
    const at = o.history.find((h) => h.status === s)?.at;
    return at ? formatWhen(at) : undefined;
  };
  const amount = o.amount ? Number(o.amount) : null;
  const deposit = o.depositAmount ? Number(o.depositAmount) : null;

  return (
    <>
      <AppBar title={o.num} back />
      <main className="screen">
        <section className="card detail-head">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <StatusPill status={o.status} />
            <span className="muted" style={{ fontSize: 13 }}>
              {o.sector}
            </span>
          </div>
          <span className="big">{amount !== null ? ars.format(amount) : "Sin cotizar"}</span>
          <span className="muted">{o.desc}</span>
        </section>

        {hold && (
          <div className="alert alert-info">
            <Clock size={18} />
            <span>
              <strong>Tu pedido está en espera:</strong> {o.onHold}. Si tenés dudas, escribinos por el chat.
            </span>
          </div>
        )}

        {error && !hold && (
          <section className="card card-pad" style={{ display: "grid", gap: 12 }}>
            <div className="alert alert-bad">
              <AlertTriangle size={18} />
              <span>
                <strong>Hay un problema con el archivo.</strong> {o.error}
              </span>
            </div>
            <Link href={`/chat?pedido=${o.num}&archivo=${o.id}`} className="btn btn-danger btn-block">
              <Upload size={18} /> Reenviar el archivo por el chat
            </Link>
          </section>
        )}

        {o.status === "CANCELLED" && (
          <div className="alert alert-bad">
            <X size={18} />
            <span>
              <strong>Este pedido fue cancelado.</strong>{" "}
              {o.canReorder ? "Lo podés volver a pedir tal cual o con cambios." : "Ya no guardamos el archivo: para repetirlo, mandalo como un pedido nuevo."}
            </span>
          </div>
        )}

        {/* D-075: volver a pedir un pedido cancelado, tal cual o modificado. */}
        {o.canReorder && !reordering && (
          <button
            className="btn btn-primary btn-block"
            onClick={() => {
              setMeasure(o.measure);
              setReorderUrgent(false);
              setReordering(true);
            }}
          >
            <RotateCcw size={18} /> Volver a pedirlo
          </button>
        )}
        {o.canReorder && reordering && (
          <section className="card card-pad" style={{ display: "grid", gap: 12 }}>
            <strong>Volver a pedir {o.num}</strong>
            <span className="muted">Usamos el mismo archivo. Si querés cambiar algo, escribilo acá; si no, mandalo así.</span>
            <label className="field">
              Medida
              <input value={measure} onChange={(e) => setMeasure(e.target.value)} maxLength={80} placeholder="Ej.: 58 x 100 cm" />
            </label>
            <div className="field">
              ¿Para cuándo?
              <UrgencyChoices
                value={reorderUrgent}
                onChange={setReorderUrgent}
                availability={urgency}
                requestedMeters={jobMeters({
                  measure: measure.trim() || o.measure,
                  requestedSpecs: o.copies ? { copies: o.copies } : undefined,
                })}
              />
            </div>
            <label className="field">
              ¿Qué cambiás? (opcional)
              <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={3} placeholder="Ej.: ahora son 20 copias en vez de 10" />
            </label>
            <span className="muted" style={{ fontSize: 13 }}>Para cambiar el archivo, mandá el nuevo por el chat después de pedirlo.</span>
            <button className="btn btn-primary btn-block" disabled={sending} onClick={() => void reorder()}>
              {sending ? "Enviando…" : "Pedirlo de nuevo"}
            </button>
            <button className="btn btn-ghost btn-block" disabled={sending} onClick={() => setReordering(false)}>
              Ahora no
            </button>
          </section>
        )}

        {o.status === "READY" && (
          <div className="alert alert-ok">
            <PackageCheck size={18} />
            <span>
              <strong>Listo para retirar.</strong> Presentá el número {o.num} en el mostrador.
            </span>
          </div>
        )}

        <section className="card card-pad">
          <dl className="kv">
            {o.material && (
              <>
                <dt>Opción de impresión</dt>
                <dd>{o.material}</dd>
              </>
            )}
            <dt>Medida</dt>
            <dd>{o.measure || "—"}</dd>
            {o.urgent && (
              <>
                <dt>Prioridad</dt>
                <dd>{URGENT_TAG}</dd>
              </>
            )}
            <dt>Precio</dt>
            <dd>{amount !== null ? ars.format(amount) : "—"}</dd>
            {o.depositRequired && (
              <>
                <dt>Seña</dt>
                <dd>
                  {deposit !== null ? `${ars.format(deposit)} · ` : ""}
                  {o.depositPaid ? "pagada" : "pendiente"}
                </dd>
                {o.depositPaid && deposit !== null && amount !== null && (
                  <>
                    <dt>Saldo a pagar</dt>
                    <dd>{ars.format(amount - deposit)}</dd>
                  </>
                )}
              </>
            )}
            <dt>Listo para retirar</dt>
            <dd>{o.readyAt ? formatWhen(o.readyAt) : "—"}</dd>
            {o.pickup && (
              <>
                <dt>Retirás en</dt>
                <dd>{o.pickup}</dd>
              </>
            )}
            <dt>Enviado por</dt>
            <dd>{o.channel === "App" ? "La app" : o.channel}</dd>
          </dl>
        </section>

        {/* Un pedido cancelado no tiene recorrido para mostrar. */}
        <h2 className="section-title" style={o.status === "CANCELLED" ? { display: "none" } : undefined}>Seguimiento</h2>
        <ol className="card timeline" style={o.status === "CANCELLED" ? { display: "none" } : undefined}>
          {error && (
            <>
              <li data-state="done">
                <span className="tl-dot">
                  <Check size={15} />
                </span>
                <span className="tl-text">
                  <strong>{JOB_STATUS_LABELS.RECEIVED}</strong>
                  <span>{when("RECEIVED")}</span>
                </span>
              </li>
              <li data-state="error">
                <span className="tl-dot">
                  <X size={15} />
                </span>
                <span className="tl-text">
                  <strong>{hold ? "En espera" : JOB_STATUS_LABELS.FILE_ERROR}</strong>
                  <span>
                    {when("FILE_ERROR")} · {hold ? o.onHold : "esperando que lo reenvíes"}
                  </span>
                </span>
              </li>
            </>
          )}
          {!error &&
            o.status !== "CANCELLED" &&
            o.steps.map((s, i) => {
              const state = i < pos || o.status === "DELIVERED" ? "done" : i === pos ? "current" : "todo";
              return (
                <li key={s} data-state={state}>
                  <span className="tl-dot">{state === "done" ? <Check size={15} /> : i + 1}</span>
                  <span className="tl-text">
                    <strong>{JOB_STATUS_LABELS[s]}</strong>
                    <span>{when(s) ?? (state === "todo" ? "Pendiente" : "")}</span>
                  </span>
                </li>
              );
            })}
        </ol>

        <h2 className="section-title">Archivos</h2>
        <section className="card">
          {o.files.length === 0 && <p className="muted" style={{ margin: 0, padding: 16 }}>No hay archivos guardados para este pedido.</p>}
          {o.files.map((f) => (
            <div key={f.name} className="file">
              <span className="file-ico">
                <FileText size={18} />
              </span>
              <span>
                {f.name}
                <small>{f.available ? f.size : "Ya no está guardado"}</small>
              </span>
            </div>
          ))}
        </section>

        <Link href={`/chat?pedido=${o.num}`} className="btn btn-ghost btn-block">
          <MessageCircle size={18} /> Consultar por este pedido
        </Link>

        {/* D-120, D-159: modificar el pedido solo en "Archivo recibido". */}
        {edited && (
          <div className="alert alert-ok">
            <Check size={18} />
            <span>{edited}</span>
          </div>
        )}
        {o.canEdit && !editing && (
          <button className="btn btn-ghost btn-block" onClick={() => (setEditing(true), setEdited(""))}>
            <Pencil size={18} /> Modificar este pedido
          </button>
        )}
        {o.canEdit && editing && (
          <EditOrder
            order={o}
            onClose={() => setEditing(false)}
            onDone={(next) => {
              setOrder(next);
              setEditing(false);
              setEdited("Listo: guardamos los cambios.");
            }}
          />
        )}

        {/* D-074: el cliente cancela solo mientras el pedido no pasó de "Cotizado". */}
        {o.canCancel && !confirming && (
          <button className="btn btn-ghost btn-block" style={{ color: "var(--color-danger)" }} onClick={() => setConfirming(true)}>
            <X size={18} /> Cancelar este pedido
          </button>
        )}
        {o.canCancel && confirming && (
          <section className="card card-pad" style={{ display: "grid", gap: 12 }}>
            <strong>¿Cancelás el pedido {o.num}?</strong>
            <span className="muted">No se puede deshacer. Si después lo querés, tenés que mandarlo de nuevo.</span>
            <button className="btn btn-danger btn-block" disabled={cancelling} onClick={() => void cancelOrder()}>
              {cancelling ? "Cancelando…" : "Sí, cancelar el pedido"}
            </button>
            <button className="btn btn-ghost btn-block" disabled={cancelling} onClick={() => setConfirming(false)}>
              No, lo dejo
            </button>
          </section>
        )}
        {/* D-190: un pedido entregado el cliente lo puede sacar de su lista. */}
        {o.canHide && <HideOrder id={id} num={o.num} onHidden={() => router.replace("/")} />}
        {o.cancelBlocked && <CancelBlocked blocked={o.cancelBlocked} />}
        {cancelError && <p className="muted center" style={{ color: "var(--color-danger)" }}>{cancelError}</p>}
      </main>
    </>
  );
}
