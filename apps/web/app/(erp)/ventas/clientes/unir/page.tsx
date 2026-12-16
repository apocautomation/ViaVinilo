"use client";

import Link from "next/link";
import { useState } from "react";
import { CheckCircle2, ChevronLeft } from "lucide-react";
import type { PendingMatch } from "@viavinilo/contracts";
import { useApiQuery } from "../../../hooks";
import { PageHead, TableMessage } from "../../../ui";
import { fullName } from "../customer";
import { MatchWhy, MergeButton } from "../merge-button";

/**
 * D-195: altas pendientes que pueden ser un cliente que ya existe (el mail no estaba en su ficha). Primero las
 * casi seguras; las de "Revisar" se parecen solo por el nombre: abrí la ficha antes de unir.
 */
export default function MergePendingPage() {
  const { data, error } = useApiQuery<PendingMatch[]>(
    "/customers/pending-matches",
    "No pudimos buscar las altas repetidas",
  );
  const [done, setDone] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState("");
  const rows = data?.filter((r) => !done.has(r.pending.id));

  return (
    <div className="page">
      <Link href="/ventas/clientes?tab=pendientes" className="back-link">
        <ChevronLeft size={16} aria-hidden /> Clientes
      </Link>
      <PageHead
        title="Altas para unir"
        help={
          <>
            Casi todos los clientes importados no tienen el mail en su ficha. Cuando escriben desde uno, el
            sistema arma un alta nueva y sus pedidos quedan ahí: no los ven en su app ni aparecen buscándolos
            por su nombre. Acá están las altas que se parecen a un cliente (por DNI, teléfono, N.º de cliente,
            nombre o empresa). Al unirlas, todo pasa a la ficha del cliente y sus próximos mails entran a su
            nombre.
          </>
        }
      />
      <section className="panel">
        {notice && (
          <div className="notice" style={{ margin: "12px 16px" }}>
            <CheckCircle2 size={16} aria-hidden /> {notice}
          </div>
        )}
        {error && (
          <p className="error" style={{ padding: "0 16px" }}>
            {error}
          </p>
        )}
        <div className="table-wrap">
          <table className="data merge-table">
            <thead>
              <tr>
                <th>Alta pendiente</th>
                <th className="num">Pedidos abiertos</th>
                <th>Cliente que puede ser</th>
                <th aria-label="Unir" />
              </tr>
            </thead>
            <tbody>
              {rows?.map(({ pending, match }) => (
                <tr key={pending.id}>
                  <td>
                    <Link href={`/ventas/clientes/${pending.id}`} className="cell-title">
                      N.º {pending.customerNumber} · {fullName(pending, pending.email)}
                    </Link>
                    {pending.email && (pending.firstName || pending.lastName) && (
                      <div className="cell-sub">{pending.email}</div>
                    )}
                  </td>
                  <td className="num" data-label="Pedidos abiertos">
                    {pending.openJobs}
                  </td>
                  <td data-label="Puede ser">
                    <Link href={`/ventas/clientes/${match.id}`} className="cell-title">
                      N.º {match.customerNumber} · {fullName(match, match.businessName)}
                    </Link>
                    <div className="cell-sub">
                      <MatchWhy match={match} />
                    </div>
                  </td>
                  <td className="cell-actions">
                    <MergeButton
                      pendingId={pending.id}
                      into={match.id}
                      intoNumber={match.customerNumber}
                      email={pending.email}
                      onDone={(r) => {
                        setDone((prev) => new Set(prev).add(pending.id));
                        setNotice(
                          `Listo: el alta N.º ${pending.customerNumber} pasó al cliente N.º ${r.customerNumber}${r.jobs ? ` con ${r.jobs === 1 ? "1 pedido" : `${r.jobs} pedidos`}` : ""}.`,
                        );
                      }}
                    />
                  </td>
                </tr>
              ))}
              {rows && rows.length === 0 && (
                <TableMessage colSpan={4}>No hay altas pendientes que se parezcan a un cliente.</TableMessage>
              )}
              {!data && !error && (
                <TableMessage colSpan={4}>Buscando altas repetidas… puede tardar unos segundos.</TableMessage>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
