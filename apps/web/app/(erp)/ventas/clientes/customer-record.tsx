"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, ChevronLeft, Plus, X } from "lucide-react";
import {
  CUSTOMER_STATUS_LABELS,
  formatPhone,
  type CustomerDetail,
  type CustomerMatch,
  type MergeResult,
} from "@viavinilo/contracts";
import { api } from "../../../lib/api";
import { errorText, useIsBranch, useIsOwner } from "../../hooks";
import { Badge, Loading, PageHead } from "../../ui";
import { fullName, STATUS_TONE } from "./customer";
import { CustomerForm, generateAppPassword, initialValues, toPayload } from "./customer-form";
import { DuplicatePanel, MatchList } from "./duplicates";

/** Respuesta de las acciones de la ficha. Aprobar dice además si se mandó la clave temporal (D-137). */
type ActionResult = CustomerDetail & { temporaryPasswordSent?: boolean };

/** Campo + botón "Agregar". Enter agrega sin mandar el formulario de la ficha. */
function AddRow({
  type,
  value,
  onChange,
  placeholder,
  onAdd,
}: {
  type: "email" | "tel";
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  onAdd: () => void;
}) {
  return (
    <div className="contact-row">
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            onAdd();
          }
        }}
        placeholder={placeholder}
        aria-label={placeholder}
      />
      <button type="button" className="btn btn-ghost" onClick={onAdd}>
        <Plus size={14} /> Agregar
      </button>
    </div>
  );
}

/** Emails y teléfonos: se agregan y quitan de a uno, y quedan en la auditoría. */
function Contacts({ customer, onChange }: { customer: CustomerDetail; onChange: () => Promise<void> }) {
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");

  async function run(fn: () => Promise<unknown>) {
    setError("");
    try {
      await fn();
      await onChange();
    } catch (e) {
      setError(errorText(e));
    }
  }

  // Este bloque va dentro del formulario de la ficha: no puede ser otro <form>.
  const add = (kind: "emails" | "phones", value: string, reset: () => void) => () => {
    if (!value.trim()) return;
    void run(async () => {
      await api(`/customers/${customer.id}/${kind}`, {
        method: "POST",
        body: JSON.stringify(kind === "emails" ? { email: value } : { phone: value }),
      });
      reset();
    });
  };

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Contacto y acceso a la app</h2>
      </div>
      <div className="panel-body form-grid">
        <div className="field field-wide">
          Emails · con cualquiera entra a la app
          <ul className="contact-list">
            {customer.emails.map((e) => (
              <li key={e.id}>
                <span>{e.email}</span>
                {e.isPrimary && <span className="mini-tag">Principal</span>}
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Quitar ${e.email}`}
                  onClick={() => void run(() => api(`/customers/${customer.id}/emails/${e.id}`, { method: "DELETE" }))}
                >
                  <X size={16} />
                </button>
              </li>
            ))}
          </ul>
          <AddRow
            type="email"
            value={email}
            onChange={setEmail}
            placeholder="Agregar email"
            onAdd={add("emails", email, () => setEmail(""))}
          />
        </div>
        <div className="field field-wide">
          Teléfonos · el principal es su WhatsApp
          <ul className="contact-list">
            {customer.phones.map((p) => (
              <li key={p.id}>
                <span className="mono">{formatPhone(p.phone)}</span>
                {p.isPrimary && <span className="mini-tag">Principal</span>}
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Quitar ${formatPhone(p.phone)}`}
                  onClick={() => void run(() => api(`/customers/${customer.id}/phones/${p.id}`, { method: "DELETE" }))}
                >
                  <X size={16} />
                </button>
              </li>
            ))}
          </ul>
          <AddRow
            type="tel"
            value={phone}
            onChange={setPhone}
            placeholder="Agregar teléfono"
            onAdd={add("phones", phone, () => setPhone(""))}
          />
        </div>
        {error && <p className="error field-wide">{error}</p>}
      </div>
    </section>
  );
}

/** El asesor pone o cambia la contraseña de la app y se la pasa al cliente (D-039). */
function AppPasswordDialog({ onClose, onConfirm }: { onClose: () => void; onConfirm: (password: string) => Promise<void> }) {
  const [password, setPassword] = useState(generateAppPassword);
  const [error, setError] = useState("");
  return (
    <div className="backdrop" onClick={onClose}>
      <form
        className="dialog"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          onConfirm(password).catch((err: unknown) => setError(errorText(err)));
        }}
      >
        <h3>Contraseña de la app</h3>
        <p className="muted">
          Pasásela al cliente por WhatsApp o en el mostrador. Al guardarla se cierran las sesiones que tenía abiertas.
        </p>
        <div className="contact-row">
          <input
            className="mono"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={8}
            required
            autoFocus
            aria-label="Nueva contraseña de la app"
          />
          <button type="button" className="btn btn-ghost" onClick={() => setPassword(generateAppPassword())}>
            Generar otra
          </button>
        </div>
        {error && <p className="error">{error}</p>}
        <div className="form-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn btn-primary">Guardar contraseña</button>
        </div>
      </form>
    </div>
  );
}

const BLOCK_TEXT = {
  block: {
    title: "Bloquear cliente",
    help: "No va a poder entrar a la app y sus mails nuevos no van a crear trabajos.",
    button: "Bloquear",
  },
  reject: {
    title: "Rechazar alta",
    help: "Queda bloqueado: no entra a la app y sus mails nuevos no crean pedidos. Los pedidos que ya mandó siguen en el tablero.",
    button: "Rechazar alta",
  },
};

function BlockDialog({
  kind = "block",
  onClose,
  onConfirm,
}: {
  kind?: keyof typeof BLOCK_TEXT;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const text = BLOCK_TEXT[kind];
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  return (
    <div className="backdrop" onClick={onClose}>
      <form
        className="dialog"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          onConfirm(reason).catch((err: unknown) => setError(errorText(err)));
        }}
      >
        <h3>{text.title}</h3>
        <p className="muted">{text.help}</p>
        <label className="field">
          Motivo
          <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} required autoFocus />
        </label>
        {error && <p className="error">{error}</p>}
        <div className="form-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn btn-danger">{text.button}</button>
        </div>
      </form>
    </div>
  );
}

/**
 * D-139: eliminar el cliente (solo el dueño). Libera su email y su teléfono para otra alta; sus pedidos
 * quedan en el historial. Para un alta repetida es mejor que rechazarla, que bloquea el email.
 */
function DeleteDialog({ number, onClose, onConfirm }: { number: number; onClose: () => void; onConfirm: () => Promise<void> }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="backdrop" onClick={onClose}>
      <div className="dialog" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <h3>Eliminar el cliente N.º {number}</h3>
        <p className="muted">
          Deja de aparecer en Clientes y ya no puede entrar a la app. Su email y su teléfono quedan libres para otra alta, y sus
          pedidos siguen en el historial. Queda registrado en la auditoría.
        </p>
        {error && <p className="error">{error}</p>}
        <div className="form-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancelar
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              onConfirm().catch((err: unknown) => {
                setError(errorText(err));
                setBusy(false);
              });
            }}
          >
            {busy ? "Eliminando…" : "Eliminar cliente"}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Invitar a la app y cargar la contraseña. La sucursal no los tiene (D-203). */
function AccessActions({
  customer,
  onPassword,
  onInvited,
  onError,
}: {
  customer: CustomerDetail;
  onPassword: () => void;
  onInvited: () => Promise<void>;
  onError: (message: string) => void;
}) {
  const invite = () =>
    void api<{ invited: number }>("/customers/invite", { method: "POST", body: JSON.stringify({ customerIds: [customer.id] }) })
      .then(onInvited)
      .catch((e: unknown) => onError(errorText(e)));
  return (
    <>
      {customer.status === "ACTIVE" && customer.emails.length > 0 && (
        <button className="btn btn-ghost" title="Le llega un mail con un link para crear su contraseña" onClick={invite}>
          {customer.appInvitedAt ? "Volver a invitar a la app" : "Invitar a la app"}
        </button>
      )}
      <button className="btn btn-ghost" onClick={onPassword}>
        {customer.appPasswordSetAt ? "Cambiar contraseña de la app" : "Cargar contraseña de la app"}
      </button>
    </>
  );
}

/** Aprobar, rechazar, bloquear y desbloquear. La sucursal no los tiene (D-203). */
function StatusActions({
  customer,
  action,
  onReason,
}: {
  customer: CustomerDetail;
  action: (path: string, body?: object, done?: string | ((res: ActionResult) => string)) => Promise<void>;
  onReason: (kind: "block" | "reject") => void;
}) {
  return (
    <>
      {customer.status === "PENDING" && (
        <button
          className="btn btn-primary"
          onClick={() => void action("approve", undefined, (r) =>
              r.temporaryPasswordSent
                ? "Alta aprobada: sus trabajos pendientes pasaron al tablero y le mandamos por mail su usuario y una clave temporal para la app."
                : "Alta aprobada: sus trabajos pendientes pasaron al tablero.",
            ).catch(() => {})}
        >
          Aprobar alta
        </button>
      )}
      {customer.status === "PENDING" && (
        <button className="btn btn-ghost" onClick={() => onReason("reject")}>
          Rechazar
        </button>
      )}
      {customer.status === "ACTIVE" && (
        <button className="btn btn-ghost" onClick={() => onReason("block")}>
          Bloquear
        </button>
      )}
      {customer.status === "BLOCKED" && (
        <button className="btn btn-ghost" onClick={() => void action("unblock", undefined, "Cliente desbloqueado.").catch(() => {})}>
          Desbloquear
        </button>
      )}
    </>
  );
}

/**
 * Ficha del cliente: la página de Clientes y el panel de Conversaciones usan la misma (D-058).
 * `embedded`: sin "volver a Clientes" y avisa con `onChanged` cuando se guarda algo.
 */
export function CustomerRecord({
  id,
  isNew = false,
  embedded = false,
  onChanged,
}: {
  id: string;
  isNew?: boolean;
  embedded?: boolean;
  onChanged?: () => void;
}) {
  const wrap = embedded ? "record-embedded" : "page page-narrow";
  const [customer, setCustomer] = useState<CustomerDetail | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(isNew ? "Cliente dado de alta. Pasale por WhatsApp su email y la contraseña de la app." : "");
  const [blocking, setBlocking] = useState<false | "block" | "reject">(false);
  const [matches, setMatches] = useState<CustomerMatch[]>([]);
  const [settingPassword, setSettingPassword] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const isOwner = useIsOwner();
  const isBranch = useIsBranch();
  const router = useRouter();

  const load = useCallback(async () => {
    try {
      setCustomer(await api<CustomerDetail>(`/customers/${id}`));
    } catch (e) {
      setError(errorText(e));
    }
  }, [id]);
  useEffect(() => void load(), [load]);

  useEffect(() => {
    if (customer?.status !== "PENDING") return setMatches([]);
    api<CustomerMatch[]>(`/customers/${customer.id}/matches`).then(setMatches).catch(() => setMatches([]));
  }, [customer?.id, customer?.status]);

  /** `done`: el aviso, o cómo armarlo con la respuesta (D-137: si se mandó la clave temporal). */
  async function action(path: string, body?: object, done?: string | ((res: ActionResult) => string)) {
    setError("");
    try {
      const res = await api<ActionResult>(`/customers/${id}/${path}`, { method: "POST", body: body ? JSON.stringify(body) : undefined });
      setCustomer(res);
      if (done) setNotice(typeof done === "string" ? done : done(res));
      onChanged?.();
    } catch (e) {
      setError(errorText(e));
      throw e;
    }
  }

  if (!customer) {
    return (
      <div className={wrap}>
        {error ? <p className="error">{error}</p> : <Loading padding={48} />}
      </div>
    );
  }

  const merge = {
    from: customer.id,
    email: customer.emails[0]?.email ?? null,
    onDone: (r: MergeResult) => router.push(`/ventas/clientes/${r.id}`),
  };

  return (
    <div className={wrap}>
      {!embedded && (
        <Link href="/ventas/clientes" className="back-link">
          <ChevronLeft size={16} /> Clientes
        </Link>
      )}
      <PageHead
        title={fullName(customer)}
        actions={
          <>
            {!isBranch && (
              <AccessActions
                customer={customer}
                onPassword={() => setSettingPassword(true)}
                onInvited={async () => {
                  await load();
                  setNotice("Invitación en camino: le llega un mail con el link para crear su contraseña.");
                }}
                onError={setError}
              />
            )}
            <Badge tone={STATUS_TONE[customer.status]}>{CUSTOMER_STATUS_LABELS[customer.status]}</Badge>
            <span className="mono muted">Cliente N.º {customer.customerNumber}</span>
            {!isBranch && <StatusActions customer={customer} action={action} onReason={setBlocking} />}
            {isOwner && (
              <button className="btn btn-danger" onClick={() => setDeleting(true)}>
                Eliminar
              </button>
            )}
          </>
        }
      />

      {notice && (
        <div className="notice">
          <CheckCircle2 size={16} aria-hidden /> {notice}
        </div>
      )}
      {error && <p className="error">{error}</p>}

      {customer.status === "PENDING" && (
        <section className="pending-box">
          <strong>Alta pendiente de aprobación</strong>
          <p>
            Llegó por mail o la pidió desde la app. Sus pedidos ya entran al tablero: aprobar es solo verificar. Revisá nombre y
            teléfono, cargá el DNI o el CUIT y aprobá. Si los datos son falsos, rechazala.
          </p>
          {/* D-140: lo que avisó el sistema al crearla (por ejemplo, un teléfono que ya es de otro cliente). */}
          {customer.internalNotes && (
            <p>
              <b>Nota:</b> {customer.internalNotes}
            </p>
          )}
          {matches.length > 0 && (
            <>
              <p>
                <b>¿Ya es cliente?</b> Hay {matches.length === 1 ? "un cliente parecido" : `${matches.length} clientes parecidos`}:
              </p>
              <MatchList matches={matches} merge={merge} />
              <p className="muted">
                Si es el mismo, unilas: sus pedidos, sus mails y el chat pasan a esa ficha, y los próximos mails entran a su
                nombre. No la rechaces: rechazar bloquea el email y sus próximos mails no crearían pedidos.
              </p>
            </>
          )}
        </section>
      )}

      <CustomerForm
        key={customer.id}
        mode="edit"
        pendingSignup={customer.status === "PENDING"}
        initial={initialValues(customer)}
        submitLabel="Guardar cambios"
        contacts={
          <Contacts
            customer={customer}
            onChange={async () => {
              await load();
              onChanged?.();
            }}
          />
        }
        onSubmit={async (v) => {
          setCustomer(
            await api<CustomerDetail>(`/customers/${customer.id}`, { method: "PATCH", body: JSON.stringify(toPayload(v, "edit")) }),
          );
          setNotice("Cambios guardados.");
          onChanged?.();
        }}
      />

      {!isBranch && !customer.appPasswordSetAt && customer.status === "ACTIVE" && (
        <p className="warn-note">
          {customer.emails.length === 0
            ? "Falta el email: cargáselo para poder invitarlo a la app. Mientras tanto podés cargarle una contraseña a mano."
            : customer.appInvitedAt
              ? `Invitado a la app el ${new Date(customer.appInvitedAt).toLocaleDateString("es-AR")}: todavía no creó su contraseña.`
              : "Todavía no tiene acceso a la app: invitalo o cargale una contraseña."}
        </p>
      )}

      {customer.status === "ACTIVE" && <DuplicatePanel key={`merge-${customer.id}`} merge={merge} />}

      {settingPassword && (
        <AppPasswordDialog
          onClose={() => setSettingPassword(false)}
          onConfirm={async (password) => {
            await action("app-password", { password }, "Contraseña guardada. Pasásela al cliente; sus sesiones anteriores se cerraron.");
            setSettingPassword(false);
          }}
        />
      )}

      {deleting && (
        <DeleteDialog
          number={customer.customerNumber}
          onClose={() => setDeleting(false)}
          onConfirm={async () => {
            await api(`/customers/${customer.id}`, { method: "DELETE" });
            onChanged?.();
            if (embedded) {
              setDeleting(false);
              setNotice("Cliente eliminado.");
            } else router.push("/ventas/clientes");
          }}
        />
      )}

      {blocking && (
        <BlockDialog
          onClose={() => setBlocking(false)}
          kind={blocking}
          onConfirm={async (reason) => {
            await action(blocking, { reason }, blocking === "reject" ? "Alta rechazada: quedó bloqueado." : "Cliente bloqueado.");
            setBlocking(false);
          }}
        />
      )}
    </div>
  );
}
