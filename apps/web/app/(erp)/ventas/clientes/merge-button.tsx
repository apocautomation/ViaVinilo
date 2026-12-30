"use client";

import { useState } from "react";
import { Merge } from "lucide-react";
import { MATCH_REASON_LABELS, type CustomerMatch, type MergeResult } from "@viavinilo/contracts";
import { api } from "../../../lib/api";
import { errorText } from "../../hooks";
import { Badge } from "../../ui";

/** D-195: por qué se parece, y si alcanza para unir sin dudar o hay que mirar la ficha. */
export function MatchWhy({ match }: { match: Pick<CustomerMatch, "reasons" | "sure"> }) {
  return (
    <span className="match-why">
      <Badge tone={match.sure ? "ok" : "warn"}>{match.sure ? "Casi seguro" : "Revisar"}</Badge>{" "}
      {match.reasons.map((r) => MATCH_REASON_LABELS[r]).join(" · ")}
    </span>
  );
}

/**
 * D-195: une el alta pendiente con la ficha del cliente. D-203: o una ficha activa repetida con la otra. Pide
 * confirmar en el mismo lugar: no se puede deshacer desde el ERP (queda en la auditoría).
 */
export function MergeButton({
  from,
  into,
  intoNumber,
  email,
  onDone,
}: {
  /** La ficha que se da de baja. */
  from: string;
  into: string;
  intoNumber: number;
  /** El mail del alta: después de unir, con él se entra a la app de ese cliente. */
  email: string | null;
  onDone: (r: MergeResult) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function merge() {
    setBusy(true);
    setError("");
    try {
      onDone(
        await api<MergeResult>(`/customers/${from}/merge`, {
          method: "POST",
          body: JSON.stringify({ into }),
        }),
      );
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  if (!confirming) {
    return (
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirming(true)}>
        <Merge size={14} aria-hidden /> Unir con N.º {intoNumber}
      </button>
    );
  }
  return (
    <span className="merge-confirm" role="group" aria-label={`Unir con el cliente N.º ${intoNumber}`}>
      <span>
        Pedidos, mails y chat pasan al N.º {intoNumber}.
        {email && (
          <>
            {" "}
            <b>{email}</b> va a poder entrar a su app: confirmá que es de este cliente.
          </>
        )}
      </span>
      <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={merge}>
        {busy ? "Uniendo…" : "Unir"}
      </button>
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        disabled={busy}
        onClick={() => setConfirming(false)}
      >
        No
      </button>
      {error && <span className="error">{error}</span>}
    </span>
  );
}
