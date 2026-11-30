"use client";

import { Fragment, useEffect, useState } from "react";
import { DEFAULT_BRANCH_CONTACTS, PICKUP_BRANCHES, PICKUP_LABELS, type BranchContacts, type PickupBranch } from "@viavinilo/contracts";
import { api } from "../../lib/api";
import { errorText } from "../hooks";

/**
 * WhatsApp y teléfono de cada sucursal (D-119). Cuando el cliente ya no puede cancelar desde la app, le
 * damos el de la sucursal donde se hace su servicio. Hasta que el dueño los carga, van unos provisorios (I-32).
 */
export function BranchContactsPanel() {
  const [contacts, setContacts] = useState<BranchContacts>(DEFAULT_BRANCH_CONTACTS);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api<BranchContacts>("/admin/branch-contacts")
      .then(setContacts)
      .catch((e: unknown) => setError(errorText(e)));
  }, []);

  const set = (branch: PickupBranch, field: "whatsapp" | "phone", value: string) => setContacts({ ...contacts, [branch]: { ...contacts[branch], [field]: value } });

  async function save() {
    setNotice("");
    setError("");
    try {
      setContacts(await api<BranchContacts>("/admin/branch-contacts", { method: "PUT", body: JSON.stringify(contacts) }));
      setNotice("Contactos guardados.");
    } catch (e) {
      setError(errorText(e));
    }
  }

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Contacto de las sucursales</h2>
      </div>
      <form
        className="panel-body form-grid"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <p className="muted field-wide" style={{ margin: 0 }}>
          Cuando el cliente ya no puede cancelar desde la app, le damos el WhatsApp (si pagó la seña) o el teléfono (si ya está en impresión) de la sucursal donde se hace su servicio.
        </p>
        {PICKUP_BRANCHES.map((b) => (
          <Fragment key={b}>
            <label className="field">
              WhatsApp de {PICKUP_LABELS[b]}
              <input inputMode="tel" value={contacts[b].whatsapp} onChange={(e) => set(b, "whatsapp", e.target.value)} required />
            </label>
            <label className="field">
              Teléfono de {PICKUP_LABELS[b]}
              <input inputMode="tel" value={contacts[b].phone} onChange={(e) => set(b, "phone", e.target.value)} required />
            </label>
          </Fragment>
        ))}
        {notice && <div className="notice field-wide">{notice}</div>}
        {error && <p className="error field-wide">{error}</p>}
        <div className="field-wide form-actions">
          <button className="btn btn-primary">Guardar</button>
        </div>
      </form>
    </section>
  );
}
