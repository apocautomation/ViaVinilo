"use client";

import Link from "next/link";
import { useState, type FormEvent, type SyntheticEvent } from "react";
import { ChevronDown } from "lucide-react";
import { CUSTOMER_STATUS_LABELS, type CustomerDetail, type CustomerListPage, type CustomerMatch, type MergeResult } from "@viavinilo/contracts";
import { api } from "../../../lib/api";
import { errorText } from "../../hooks";
import { fullName } from "./customer";
import { MatchWhy, MergeButton } from "./merge-button";

function CustomerLink({ customer }: { customer: Pick<CustomerMatch, "id" | "customerNumber" | "firstName" | "lastName" | "businessName"> }) {
  return (
    <Link href={`/ventas/clientes/${customer.id}`}>
      N.º {customer.customerNumber} · {fullName(customer, customer.businessName)}
    </Link>
  );
}

/** Lo que se une: la ficha abierta, su mail y a dónde ir después. */
interface MergeFrom {
  from: string;
  email: string | null;
  onDone: (r: MergeResult) => void;
}

/** Clientes parecidos a la ficha abierta, cada uno con su botón de unir (D-195, D-203). */
export function MatchList({ matches, merge }: { matches: CustomerMatch[]; merge: MergeFrom }) {
  return (
    <ul className="match-list">
      {matches.map((m) => (
        <li key={m.id}>
          <div>
            <CustomerLink customer={m} />{" "}
            <span className="muted">({CUSTOMER_STATUS_LABELS[m.status]})</span>
            <MatchWhy match={m} />
          </div>
          <MergeButton {...merge} into={m.id} intoNumber={m.customerNumber} />
        </li>
      ))}
    </ul>
  );
}

/**
 * D-203: la otra ficha, buscada por su N.º cuando no está entre las parecidas (por ejemplo, la importada de
 * Runamatic con otro nombre). Si no se puede unir con esa, lo dice la API.
 */
function MergeByNumber({ merge }: { merge: MergeFrom }) {
  const [number, setNumber] = useState("");
  const [found, setFound] = useState<CustomerDetail | null>(null);
  const [error, setError] = useState("");

  async function search(e: FormEvent) {
    e.preventDefault();
    const n = Number(number);
    setFound(null);
    setError("");
    try {
      const { items } = await api<CustomerListPage>(`/customers?number=${n}&status=ACTIVE`);
      const hit = items.find((c) => c.id !== merge.from);
      if (hit) setFound(hit);
      else setError(`No hay otro cliente activo con el N.º ${n}`);
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <form className="merge-by-number" onSubmit={(e) => void search(e)}>
      <label className="field">
        N.º de la otra ficha
        <input
          inputMode="numeric"
          required
          maxLength={9}
          value={number}
          onChange={(e) => {
            setNumber(e.target.value.replace(/\D/g, ""));
            setFound(null);
          }}
        />
      </label>
      <button type="submit" className="btn btn-ghost">
        Buscar ficha
      </button>
      {found && (
        <div className="merge-found">
          <CustomerLink customer={found} />
          <MergeButton key={found.id} {...merge} into={found.id} intoNumber={found.customerNumber} />
        </div>
      )}
      {error && <span className="error">{error}</span>}
    </form>
  );
}

/**
 * D-203: unir una ficha activa con la otra del mismo cliente. Va al final y cerrado: la mayoría no está repetida,
 * y buscar las parecidas compara contra todos los clientes.
 */
export function DuplicatePanel({ merge }: { merge: MergeFrom }) {
  const [matches, setMatches] = useState<CustomerMatch[] | null>(null);

  function onToggle(e: SyntheticEvent<HTMLDetailsElement>) {
    if (!e.currentTarget.open || matches) return;
    // Si falla, queda el buscador por N.º.
    api<CustomerMatch[]>(`/customers/${merge.from}/matches`).then(setMatches).catch(() => setMatches([]));
  }

  return (
    <details className="panel duplicate-panel" onToggle={onToggle}>
      <summary className="panel-head">
        <h2>¿Tiene otra ficha?</h2>
        <ChevronDown size={16} aria-hidden />
      </summary>
      <div className="panel-body">
        <p className="muted">
          Unilas para que quede una sola: los pedidos, mails, teléfonos y el chat de esta ficha pasan a la otra, y esta se da
          de baja. Si el cliente usa la app con esta ficha, va a tener que volver a entrar. No se puede deshacer.
        </p>
        {matches === null && <p className="muted">Buscando fichas parecidas…</p>}
        {matches && matches.length > 0 && <MatchList matches={matches} merge={merge} />}
        <MergeByNumber merge={merge} />
      </div>
    </details>
  );
}
