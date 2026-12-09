"use client";

import { useState } from "react";
import { needsSenderIdentity, senderIdentitySchema, type AppCustomer, type SenderIdentity } from "@viavinilo/contracts";
import { api, useSession } from "./session";

export interface SenderDraft {
  firstName: string;
  lastName: string;
  businessName: string;
  noBusinessName: boolean;
}

const draftOf = (me: AppCustomer): SenderDraft => ({
  firstName: me.firstName ?? "",
  lastName: me.lastName ?? "",
  businessName: me.businessName ?? "",
  noBusinessName: me.noBusinessName,
});

/**
 * D-167: para enviar un trabajo hacen falta el nombre y la empresa o marca (o "No tengo"). Si la ficha
 * ya los tiene, se muestran en una línea con "Cambiar"; si falta algo, se piden antes de enviar.
 * `save` guarda los cambios en la ficha y devuelve false si no se pudo.
 */
export function useSenderIdentity() {
  const { me, setMe } = useSession();
  const [draft, setDraft] = useState<SenderDraft>(() => draftOf(me));
  const [editing, setEditing] = useState(() => needsSenderIdentity(me));
  const [error, setError] = useState("");
  const parsed = senderIdentitySchema.safeParse(draft);

  async function save(): Promise<boolean> {
    if (!editing) return true;
    if (!parsed.success) return false;
    setError("");
    try {
      setMe(await api<AppCustomer>("/app/me/identity", { method: "PATCH", body: JSON.stringify(parsed.data satisfies SenderIdentity) }));
      setEditing(false);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pudimos guardar tus datos");
      return false;
    }
  }

  return { me, draft, setDraft, editing, setEditing, ok: !editing || parsed.success, error, save };
}

export function SenderFields({ sender }: { sender: ReturnType<typeof useSenderIdentity> }) {
  const { me, draft, setDraft, editing, setEditing, error } = sender;
  if (!editing) {
    const who = [[me.firstName, me.lastName].filter(Boolean).join(" "), me.businessName].filter(Boolean).join(" · ");
    return (
      <p className="sender-line">
        Lo envía <b>{who}</b>
        <button type="button" className="link-btn" onClick={() => setEditing(true)}>
          Cambiar
        </button>
      </p>
    );
  }
  const set = (patch: Partial<SenderDraft>) => setDraft({ ...draft, ...patch });
  return (
    <div className="sender-fields">
      <p className="muted">Así el taller sabe quién sos aunque mandes con el nombre de tu marca.</p>
      <div className="row">
        <label className="field">
          Nombre
          <input value={draft.firstName} onChange={(e) => set({ firstName: e.target.value })} autoComplete="given-name" required />
        </label>
        <label className="field">
          Apellido
          <input value={draft.lastName} onChange={(e) => set({ lastName: e.target.value })} autoComplete="family-name" required />
        </label>
      </div>
      <label className="field">
        Empresa o marca
        <input
          value={draft.noBusinessName ? "" : draft.businessName}
          onChange={(e) => set({ businessName: e.target.value })}
          disabled={draft.noBusinessName}
          autoComplete="organization"
          placeholder={draft.noBusinessName ? "No tengo" : "Ej.: Corazón Textil"}
        />
      </label>
      <label className="check-line">
        <input type="checkbox" checked={draft.noBusinessName} onChange={(e) => set({ noBusinessName: e.target.checked })} /> No tengo empresa ni marca
      </label>
      {error && <p className="form-error">{error}</p>}
    </div>
  );
}
