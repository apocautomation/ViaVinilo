"use client";

import { useState } from "react";
import { isBranchUser, JOB_STATUS_LABELS, PICKUP_BRANCHES, PICKUP_LABELS, USER_ROLE_LABELS, USER_ROLES, type JobStatus, type PickupBranch, type UserRole } from "@viavinilo/contracts";

/** Lo que ve y hace un usuario del equipo: roles, tableros, pasos, sucursal y totales (D-067, D-124, D-133). */

export interface SectorRef {
  id: string;
  name: string;
}

interface AccessSource {
  roles: UserRole[];
  sectors: SectorRef[];
  stages: JobStatus[];
  branch: PickupBranch | null;
  seesBothBranches: boolean;
  canSeeBilling: boolean;
}

/** Pasos de un tablero que se pueden dar o quitar a un usuario de producción (D-124). */
const BOARD_STEPS: JobStatus[] = ["RECEIVED", "DOWNLOADED", "PREPARED", "FILE_ERROR", "QUOTED", "DEPOSIT_RECEIVED", "PRINTED", "CALENDERING", "READY", "DELIVERED"];

export function SectorChecks({ sectors, value, onChange }: { sectors: SectorRef[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="check-grid">
      {sectors.map((s) => (
        <label key={s.id} className="check">
          <input type="checkbox" checked={value.includes(s.id)} onChange={(e) => onChange(e.target.checked ? [...value, s.id] : value.filter((x) => x !== s.id))} />
          {s.name}
        </label>
      ))}
    </div>
  );
}

export function useAccess(user: AccessSource | null) {
  const [roles, setRoles] = useState<UserRole[]>(user?.roles ?? ["PRODUCTION"]);
  const [sectorIds, setSectorIds] = useState<string[]>(user?.sectors.map((s) => s.id) ?? []);
  const [canSeeBilling, setCanSeeBilling] = useState(user?.canSeeBilling ?? false);
  const [stages, setStages] = useState<JobStatus[]>(user?.stages ?? []);
  const [branch, setBranch] = useState<PickupBranch | null>(user?.branch ?? null);
  const [seesBothBranches, setSeesBothBranches] = useState(user?.seesBothBranches ?? false);
  const onlyProduction = roles.length > 0 && roles.every((r) => r === "PRODUCTION");
  const isBranch = isBranchUser({ roles });
  // D-133: Sucursal va solo; marcar otro rol lo saca, y marcarlo saca los demás.
  const pickRole = (r: UserRole, on: boolean) =>
    setRoles(on ? (r === "BRANCH" ? ["BRANCH"] : [...roles.filter((x) => x !== "BRANCH"), r]) : roles.filter((x) => x !== r));
  return {
    roles,
    pickRole,
    sectorIds,
    setSectorIds,
    canSeeBilling,
    setCanSeeBilling,
    stages,
    setStages,
    branch,
    setBranch,
    seesBothBranches,
    setSeesBothBranches,
    onlyProduction,
    isBranch,
    valid: roles.length > 0 && (!isBranch || branch !== null),
    payload: { roles, sectorIds, stages: onlyProduction ? stages : [], canSeeBilling: isBranch ? false : canSeeBilling, branch: isBranch ? branch : null, seesBothBranches: isBranch && seesBothBranches },
  };
}

type Access = ReturnType<typeof useAccess>;

function BoardsChoice({ a, sectors }: { a: Access; sectors: SectorRef[] }) {
  if (a.onlyProduction) return <SectorChecks sectors={sectors} value={a.sectorIds} onChange={a.setSectorIds} />;
  if (a.isBranch) {
    const which = a.seesBothBranches ? "los pedidos de su sucursal y, si lo elige, también los de la otra" : "solo los pedidos que se retiran en su sucursal";
    return <span className="muted">Todos, con {which}. Consulta y entrega: pasa los impresos a listos para retirar y a entregados.</span>;
  }
  return <span className="muted">Dueño y Atención ven todos los tableros.</span>;
}

function BoardsField({ a, sectors }: { a: Access; sectors: SectorRef[] }) {
  return (
    <div className="field">
      Tableros que ve
      <BoardsChoice a={a} sectors={sectors} />
    </div>
  );
}

function BranchField({ a }: { a: Access }) {
  return (
    <div className="field">
      Sucursal
      <div className="check-grid">
        {PICKUP_BRANCHES.map((b) => (
          <label key={b} className="check">
            <input type="radio" name="branch" checked={a.branch === b} onChange={() => a.setBranch(b)} />
            {PICKUP_LABELS[b]}
          </label>
        ))}
      </div>
      {/* D-186: para consultar por un cliente que se acerca a la otra sucursal. */}
      <label className="check">
        <input type="checkbox" checked={a.seesBothBranches} onChange={(e) => a.setSeesBothBranches(e.target.checked)} />
        Puede ver también los pedidos de la otra sucursal (en el tablero, con el tilde «Ver las dos sucursales»)
      </label>
    </div>
  );
}

function StagesField({ a }: { a: Access }) {
  return (
    <div className="field">
      Pasos del tablero que ve
      <span className="muted">Sin marcar ninguno, ve todos. En Calandrado, por ejemplo: quien imprime, de "Archivo recibido" a "Imprimiendo"; quien calandra, "En proceso de calandra" y "Listo para retirar".</span>
      <div className="check-grid">
        {BOARD_STEPS.map((s) => (
          <label key={s} className="check">
            <input type="checkbox" checked={a.stages.includes(s)} onChange={(e) => a.setStages(e.target.checked ? [...a.stages, s] : a.stages.filter((x) => x !== s))} />
            {JOB_STATUS_LABELS[s]}
          </label>
        ))}
      </div>
    </div>
  );
}

function BillingField({ a }: { a: Access }) {
  const fixed = a.isBranch ? "La sucursal no ve los totales." : a.roles.includes("OWNER") ? "El dueño siempre ve los totales de Inicio." : null;
  return (
    <div className="field">
      Totales en pesos
      {fixed ? (
        <span className="muted">{fixed}</span>
      ) : (
        <label className="check">
          <input type="checkbox" checked={a.canSeeBilling} onChange={(e) => a.setCanSeeBilling(e.target.checked)} />
          Puede ver el total entregado, cotizado y las señas en Inicio
        </label>
      )}
    </div>
  );
}

export function AccessFields({ a, sectors }: { a: Access; sectors: SectorRef[] }) {
  return (
    <>
      <div className="field">
        Rol
        <div className="check-grid">
          {USER_ROLES.map((r) => (
            <label key={r} className="check">
              <input type="checkbox" checked={a.roles.includes(r)} onChange={(e) => a.pickRole(r, e.target.checked)} />
              {USER_ROLE_LABELS[r]}
            </label>
          ))}
        </div>
      </div>
      <BoardsField a={a} sectors={sectors} />
      {a.isBranch && <BranchField a={a} />}
      {a.onlyProduction && <StagesField a={a} />}
      <BillingField a={a} />
    </>
  );
}
