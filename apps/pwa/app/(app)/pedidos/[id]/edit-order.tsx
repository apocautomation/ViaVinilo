"use client";

import { useState, type FormEvent } from "react";
import type { AppOrder } from "@viavinilo/contracts";
import { FileDrop, UploadProgress, useUpload } from "../../../upload-parts";
import { progressPercent } from "../../../upload";
import { VariantPicker } from "../../../variant-picker";

/**
 * "Modificar este pedido" (D-119): medida, copias, material, archivo y aclaración. Lo que se deja vacío
 * no cambia. Si estaba cotizado y cambia algo del precio, el taller lo cotiza de nuevo.
 */
export function EditOrder({ order, onDone, onClose }: { order: AppOrder; onDone: (next: AppOrder) => void; onClose: () => void }) {
  const [width, setWidth] = useState("");
  const [height, setHeight] = useState("");
  const [unit, setUnit] = useState<"cm" | "m">("cm");
  const [copies, setCopies] = useState(order.copies ? String(order.copies) : "");
  const [variant, setVariant] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [fileMode, setFileMode] = useState<"replace" | "add">("replace");
  const [note, setNote] = useState("");
  const { progress, error, send } = useUpload<AppOrder>(`/app/jobs/${encodeURIComponent(order.id)}/edit`);

  const num = (v: string) => Number(v.replace(",", ".")) * (unit === "m" ? 100 : 1);
  const measureSet = width !== "" && height !== "";
  const measureOk = !measureSet || (num(width) > 0 && num(height) > 0);
  const copiesChanged = copies !== "" && Number(copies) !== order.copies;
  const changed = measureSet || copiesChanged || variant !== null || file !== null || note.trim() !== "";
  const ready = changed && measureOk && (copies === "" || Number(copies) >= 1) && progress === null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready) return;
    const form = new FormData();
    if (measureSet) {
      form.append("widthCm", String(num(width)));
      form.append("heightCm", String(num(height)));
    }
    if (copiesChanged) form.append("copies", copies);
    if (variant) form.append("variant", variant);
    if (note.trim()) form.append("note", note.trim());
    if (file) {
      form.append("fileMode", fileMode);
      form.append("file", file);
    }
    const next = await send(file, form);
    if (next) onDone(next);
  }

  return (
    <form className="card card-pad compose" onSubmit={submit} aria-label={`Modificar ${order.num}`}>
      <strong>Modificar {order.num}</strong>
      <span className="muted">Completá solo lo que cambia. {order.status === "QUOTED" ? "Si cambiás la medida, las copias, la opción o el archivo, te pasamos el precio de nuevo." : ""}</span>

      <h2 className="section-title">Medida{order.measure ? ` (hoy: ${order.measure})` : ""}</h2>
      <div className="compose-measure">
        <label className="field">
          Ancho
          <input inputMode="decimal" value={width} onChange={(e) => setWidth(e.target.value.replace(/[^\d.,]/g, ""))} />
        </label>
        <span aria-hidden>×</span>
        <label className="field">
          Alto / largo
          <input inputMode="decimal" value={height} onChange={(e) => setHeight(e.target.value.replace(/[^\d.,]/g, ""))} />
        </label>
        <label className="field">
          Unidad
          <select value={unit} onChange={(e) => setUnit(e.target.value as "cm" | "m")}>
            <option value="cm">cm</option>
            <option value="m">metros</option>
          </select>
        </label>
        <label className="field">
          Copias
          <input inputMode="numeric" value={copies} onChange={(e) => setCopies(e.target.value.replace(/\D/g, ""))} />
        </label>
      </div>

      <VariantPicker sectorCode={order.sectorCode} value={variant} onChange={setVariant} onList={() => undefined} title={`¿Cambiás la opción de impresión?${order.material ? ` (hoy: ${order.material})` : ""}`} />

      <h2 className="section-title">Archivo</h2>
      <FileDrop file={file} prompt="Tocá para elegir el archivo nuevo" onChange={setFile} />
      {file && (
        <div className="choices">
          <button type="button" className="choice" aria-pressed={fileMode === "replace"} onClick={() => setFileMode("replace")}>
            Reemplaza al que mandé
          </button>
          <button type="button" className="choice" aria-pressed={fileMode === "add"} onClick={() => setFileMode("add")}>
            Se suma a lo que mandé
          </button>
        </div>
      )}

      <h2 className="section-title">Aclaración (opcional)</h2>
      <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={800} placeholder="Ej.: el fondo va blanco" />

      {error && <p className="form-error">{error}</p>}
      <UploadProgress progress={progress} />
      <button className="btn btn-primary btn-block" disabled={!ready}>
        {progress !== null ? `Guardando… ${progressPercent(progress)}%` : "Guardar los cambios"}
      </button>
      <button type="button" className="btn btn-ghost btn-block" disabled={progress !== null} onClick={onClose}>
        Ahora no
      </button>
    </form>
  );
}
