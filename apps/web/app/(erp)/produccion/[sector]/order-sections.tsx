import { useState } from "react";
import Link from "next/link";
import { MailBody } from "../../mail-body";
import { pickupDays, typedHour } from "./pickup-days";
import { Select } from "../../select";
import { ExternalLink, Pencil } from "lucide-react";
import { DownloadButton } from "./download-button";
import {
  PICKUP_BRANCHES,
  PICKUP_LABELS,
  maskAmount,
  URGENCY_FREE_STATUSES,
  URGENT_TAG,
  type FileErrorReason,
  type JobDetail,
  type JobStatus,
  type MachineRef,
} from "@viavinilo/contracts";
import { ars, MoneyInput } from "../../ui";
import { FILE_CHECK_TITLE, isOpenJob, type PanelMode } from "./board-rules";
import { LinkNote } from "./job-actions";
import { SUBMIT_LABELS, groupLabel } from "./order-form";
import type { OrderPanelState } from "./use-order-panel";

const TZ = "America/Argentina/Salta";
const when = new Intl.DateTimeFormat("es-AR", {
  timeZone: TZ,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function size(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function CustomerBlock({ job }: { job: JobDetail }) {
  return (
    <section className="order-block">
      <h3>Cliente</h3>
      <p className="order-strong">
        {job.customer.name ?? "Cliente sin nombre"}{" "}
        <span className="muted">· Cliente N.º {job.customer.number}</span>
      </p>
      <p className="muted">Entró el {when.format(new Date(job.createdAt))}</p>
    </section>
  );
}

/** D-086: la medida se corrige acá. */
type InlineEditProps = {
  /** Lo que se ve cuando no se está editando. */
  text: string;
  /** Valor con el que arranca el campo. */
  initial: string;
  /** Qué se corrige, para el lápiz y el campo: "la medida", "el precio". */
  what: string;
  /** Nombre del campo para lectores de pantalla. */
  label: string;
  placeholder: string;
  /** Campo de pesos con máscara (D-055) en lugar de texto libre. */
  money?: boolean;
  p: OrderPanelState;
  /** Guarda el valor; devuelve si salió bien. */
  save: (value: string) => Promise<boolean>;
};

/** Dato del pedido que el taller corrige en el lugar: lápiz, campo, Guardar y Volver (D-086, D-161). */
function InlineEdit({ text, initial, what, label, placeholder, money, p, save }: InlineEditProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = async () => {
    if (await save((draft ?? "").trim())) setDraft(null);
  };
  if (draft === null) {
    return (
      <>
        {text}{" "}
        <button
          type="button"
          className="btn btn-ghost btn-sm icon-only"
          aria-label={`Corregir ${what}`}
          title={`Corregir ${what}`}
          disabled={p.busy}
          onClick={() => setDraft(initial)}
        >
          <Pencil size={13} aria-hidden />
        </button>
      </>
    );
  }
  const Input = money ? MoneyInput : "input";
  return (
    <span className="order-measure-edit">
      <Input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && void commit()}
        maxLength={money ? 20 : 80}
        placeholder={placeholder}
        aria-label={label}
        autoFocus
      />
      <button type="button" className="btn btn-primary btn-sm" disabled={p.busy} onClick={() => void commit()}>
        Guardar
      </button>
      <button type="button" className="btn btn-ghost btn-sm" disabled={p.busy} onClick={() => setDraft(null)}>
        Volver
      </button>
    </span>
  );
}

function MeasureField({ job, p }: { job: JobDetail; p: OrderPanelState }) {
  const text = job.measure || "No la escribió";
  if (job.readOnly) return <>{text}</>;
  return (
    <InlineEdit
      text={text}
      initial={job.measure ?? ""}
      what="la medida"
      label="Medida pedida"
      placeholder="Ej.: 58 x 100 cm"
      p={p}
      save={(measure) => p.patch("measure", { measure })}
    />
  );
}

/** D-161: el precio se corrige después de cotizar, mientras el pedido sigue abierto. */
function PriceField({ job, p }: { job: JobDetail; p: OrderPanelState }) {
  if (!job.quotedAmount) return <>Sin cotizar</>;
  const text = ars.format(Number(job.quotedAmount));
  if (job.readOnly || !isOpenJob(job)) return <>{text}</>;
  return (
    <InlineEdit
      text={text}
      initial={maskAmount(job.quotedAmount.replace(".", ","))}
      what="el precio"
      label="Precio en pesos"
      placeholder="Ej.: 10.550"
      money
      p={p}
      save={(amount) => p.patch("price", { amount })}
    />
  );
}

export function OrderBlock({ job, p }: { job: JobDetail; p: OrderPanelState }) {
  const message = job.requestedSpecs?.body || job.requestedSpecs?.note || "";
  return (
    <section className="order-block">
      <h3>Pedido</h3>
      {job.description && <p className="order-strong">{job.description}</p>}
      {/* D-185: el mail sin sus links. Los que sirven (Drive, WeTransfer…) ya están en Archivos, de a uno; los
          demás del aviso de WeTransfer (logo, botones, pie) eran 10 botones iguales que confundían. */}
      {message && <MailBody body={message} className="order-message" showLinks={false} />}
      <dl className="kv order-kv">
        <dt>Medida</dt>
        <dd>
          <MeasureField job={job} p={p} />
        </dd>
        {job.material && (
          <>
            <dt>Opción de impresión</dt>
            <dd>{job.material.name}</dd>
          </>
        )}
        <MoneyRows job={job} p={p} />
      </dl>
    </section>
  );
}

/** Precio, seña y hora estimada de retiro. */
function MoneyRows({ job, p }: { job: JobDetail; p: OrderPanelState }) {
  return (
    <>
      <dt>Precio</dt>
      <dd>
        <PriceField job={job} p={p} />
      </dd>
      {job.depositRequired && (
        <>
          <dt>Seña</dt>
          <dd>
            {job.depositAmount ? `${ars.format(Number(job.depositAmount))} · ` : ""}
            {job.depositPaidAt ? "recibida" : "pendiente"}
          </dd>
        </>
      )}
      {job.receiptAt && (
        <>
          <dt>Comprobante</dt>
          <dd>
            {/* D-132: el cliente lo mandó por el chat o por mail; se mira en Conversaciones. */}
            <span className="chip chip-receipt">Recibido {when.format(new Date(job.receiptAt))}</span>{" "}
            {!job.readOnly && <Link href="/ventas/conversaciones">Ver en Conversaciones</Link>}
          </dd>
        </>
      )}
      {job.estimatedReadyAt && (
        <>
          <dt>Listo para retirar</dt>
          <dd>{when.format(new Date(job.estimatedReadyAt))}</dd>
        </>
      )}
    </>
  );
}

export function FilesBlock({ job, p }: { job: JobDetail; p: OrderPanelState }) {
  return (
    <section className="order-block">
      <h3>Archivos</h3>
      {job.files.length === 0 && <p className="muted">Este pedido no tiene archivos guardados.</p>}
      <ul className="order-files">
        {job.files.map((f) => (
          <li key={f.id}>
            <span className="order-file-name" title={f.filename}>
              {f.filename} <small className="muted">{size(f.sizeBytes)}</small>
            </span>
            {f.purgedAt ? (
              <span className="muted">Se borró por antigüedad</span>
            ) : job.readOnly ? null : (
              <DownloadButton downloaded={f.downloadedAt !== null} onClick={() => void p.download(f)} small />
            )}
          </li>
        ))}
        {job.externalLinks.map((link) => (
          <li key={link}>
            <a className="order-file-name" href={link} target="_blank" rel="noreferrer noopener" title={link}>
              <ExternalLink size={13} aria-hidden /> {link}
            </a>
          </li>
        ))}
      </ul>
      {job.fileCheck && (
        <p className={`file-check ${job.fileCheck.verdict === "unknown" ? "hint" : job.fileCheck.verdict}`}>
          <b>{FILE_CHECK_TITLE[job.fileCheck.verdict]}:</b> {job.fileCheck.detail}
        </p>
      )}
      <LinkNote check={job.fileCheck} />
    </section>
  );
}

/** Una lista del panel que cambia un dato del pedido apenas se elige otra opción. */
function SettingSelect({
  title,
  label,
  value,
  disabled,
  empty,
  options,
  onChange,
}: {
  title: string;
  label: string;
  value: string;
  disabled: boolean;
  /** Texto de la opción vacía; sin él, la lista no se puede dejar vacía. */
  empty?: string;
  options: { value: string; text: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <section className="order-block">
      <h3>{title}</h3>
      <Select
        value={value}
        disabled={disabled}
        ariaLabel={label}
        onChange={onChange}
        placeholder={empty}
        options={[...(empty !== undefined ? [{ value: "", label: empty }] : []), ...options.map((o) => ({ value: o.value, label: o.text }))]}
      />
    </section>
  );
}

type SettingProps = { job: JobDetail; p: OrderPanelState };

function PickupSetting({ job, p }: SettingProps) {
  if (!isOpenJob(job)) return null;
  return (
    <SettingSelect
      title="Retiro"
      label="Sucursal donde retira"
      value={job.pickupBranch ?? ""}
      disabled={p.busy || job.readOnly}
      empty="Sin definir"
      options={PICKUP_BRANCHES.map((b) => ({ value: b, text: `Retira en ${PICKUP_LABELS[b]}` }))}
      onChange={(v) => void p.patch("pickup", { branch: v || null })}
    />
  );
}

/** D-162: el taller marca los pedidos que se envían; en el tablero van con el color de Envío. */
function ShippingSetting({ job, p }: SettingProps) {
  if (!isOpenJob(job)) return null;
  return (
    <SettingCheckbox
      title="Envío"
      label="Se envía (no lo retira en una sucursal)"
      checked={job.shipping}
      disabled={p.busy}
      onToggle={() => void p.patch("shipping", { shipping: !job.shipping })}
    />
  );
}

function SettingCheckbox(props: { title: string; label: string; checked: boolean; disabled: boolean; onToggle: () => void }) {
  return (
    <section className="order-block">
      <h3>{props.title}</h3>
      <label className="check">
        <input type="checkbox" checked={props.checked} disabled={props.disabled} onChange={props.onToggle} />
        <span>{props.label}</span>
      </label>
    </section>
  );
}

function VariantSetting({ job, p }: SettingProps) {
  if (job.variants.length === 0 && !job.variant) return null;
  return (
    <SettingSelect
      title="Opción de impresión"
      label="Opción de impresión del pedido"
      value={job.variant?.id ?? ""}
      disabled={p.busy || job.readOnly || !isOpenJob(job)}
      empty="Sin definir"
      options={job.variants.map((v) => ({ value: v.id, text: `${v.code} · ${v.name}` }))}
      onChange={(v) => void p.patch("variant", { variantId: v || null })}
    />
  );
}

function ServiceSetting({ job, p }: SettingProps) {
  if (job.services.length === 0 || !isOpenJob(job)) return null;
  return (
    <SettingSelect
      title="Servicio"
      label="Servicio del pedido"
      value={job.sector.code}
      disabled={p.busy}
      options={job.services.map((s) => ({ value: s.code, text: s.name }))}
      onChange={(v) => void p.patch("service", { sector: v })}
    />
  );
}

function MachineSetting({ job, p, machines }: SettingProps & { machines: readonly MachineRef[] }) {
  if (!isOpenJob(job) || machines.length === 0) return null;
  return (
    <SettingSelect
      title="Máquina"
      label="Máquina del pedido"
      value={job.machine?.id ?? ""}
      disabled={p.busy}
      empty="Sin máquina asignada"
      options={machines.map((m) => ({ value: m.id, text: m.name }))}
      onChange={(v) => void p.patch("machine", { machineId: v || null })}
    />
  );
}

function UrgentSetting({ job, p }: SettingProps) {
  if ((URGENCY_FREE_STATUSES as readonly JobStatus[]).includes(job.status)) return null;
  return (
    <SettingCheckbox
      title="Servicio de urgencia"
      label={URGENT_TAG}
      checked={job.urgent}
      disabled={p.busy}
      onToggle={() => void p.patch("urgent", { urgent: !job.urgent })}
    />
  );
}

/** Retiro, opción de impresión, servicio, máquina y urgencia: cada uno se guarda al elegirlo. La sucursal ve el retiro y la opción (D-133). */
export function SettingsBlocks({ job, p, machines }: SettingProps & { machines: readonly MachineRef[] }) {
  return (
    <>
      <PickupSetting job={job} p={p} />
      <VariantSetting job={job} p={p} />
      {!job.readOnly && (
        <>
          <ShippingSetting job={job} p={p} />
          <UrgentSetting job={job} p={p} />
          <ServiceSetting job={job} p={p} />
          <MachineSetting job={job} p={p} machines={machines} />
        </>
      )}
    </>
  );
}

function QuoteFields({ job }: { job: JobDetail }) {
  return (
    <>
      <h3>Cotizar</h3>
      {/* D-196: la medida real se carga acá mismo; la sucursal también cotiza y no tiene el lápiz de la medida. */}
      <label className="field">
        Medida real del trabajo
        <input
          name="measure"
          defaultValue={job.measure ?? ""}
          placeholder="Ej.: 58 x 100 cm"
          maxLength={80}
          autoFocus={!job.measure}
        />
        <small className="muted">Si el cliente no la escribió o no es la que lleva, poné la real.</small>
      </label>
      <label className="field">
        Precio (pesos)
        <MoneyInput
          name="amount"
          placeholder="Ej.: 20.000"
          defaultValue={job.quotedAmount ? job.quotedAmount.replace(".", ",") : ""}
          required
          autoFocus={!!job.measure}
        />
      </label>
      <label className="field">
        Seña que tiene que dejar (opcional)
        <MoneyInput
          name="deposit"
          placeholder="Ej.: 10.000 · vacío si no lleva seña"
          defaultValue={job.depositAmount ? job.depositAmount.replace(".", ",") : ""}
        />
        <small className="muted">
          Si cargás un monto, el cliente lo ve en su app y el pedido queda esperando la seña.
        </small>
      </label>
      <ReadyAtFields />
    </>
  );
}

function ErrorFields({ reasons }: { reasons: readonly FileErrorReason[] }) {
  const [reason, setReason] = useState("");
  return (
    <>
      <h3>Error de archivo</h3>
      <label className="field">
        Motivo
        <Select name="reason" value={reason} onChange={setReason} placeholder="Elegí el motivo o escribilo abajo" ariaLabel="Motivo" options={reasons.map((r) => ({ value: r.id, label: r.label }))} />
      </label>
      {/* D-170: el motivo también se puede escribir; es lo que le llega al cliente. */}
      <label className="field">
        {reason ? "Detalle para el cliente (opcional)" : "Qué tiene el archivo"}
        <textarea name="note" rows={2} maxLength={500} placeholder={reason ? undefined : "Por ejemplo: la medida del archivo no coincide con la que pediste"} />
      </label>
    </>
  );
}

function ModeFields({
  mode,
  job,
  reasons,
}: {
  mode: PanelMode;
  job: JobDetail;
  reasons: readonly FileErrorReason[];
}) {
  switch (mode) {
    case "quote":
      return <QuoteFields job={job} />;
    case "error":
      return <ErrorFields reasons={reasons} />;
    case "cancel":
      return (
        <>
          <h3>Cancelar el pedido</h3>
          <label className="field">
            Motivo
            <textarea name="note" rows={2} maxLength={500} required autoFocus />
          </label>
        </>
      );
    case "group":
      return <GroupFields job={job} />;
    case "board":
      return (
        <>
          <h3>No va en este tablero</h3>
          <label className="field">
            ¿A qué tablero va?
            <select name="board" required defaultValue="" autoFocus>
              <option value="" disabled>
                Elegí el tablero
              </option>
              {job.boards.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <p className="muted">
            El pedido sale de {job.sector.name} y entra al otro tablero, donde se vuelve a controlar el archivo. Al cliente no le llega aviso:
            decile vos que la próxima vez lo mande al mail de ese tablero.
          </p>
        </>
      );
    case "delete":
      return (
        <>
          <h3>Eliminar el pedido</h3>
          <p className="file-check error">
            <b>{job.label} deja de verse</b> en el tablero, en los listados y en la app del cliente. No se le
            avisa al cliente y no se puede deshacer desde el sistema. Si el cliente lo dio de baja, usá
            «Cancelar».
          </p>
          <label className="field">
            ¿Por qué se elimina?
            <textarea
              name="note"
              rows={2}
              minLength={3}
              maxLength={300}
              required
              autoFocus
              placeholder="Ej.: pedido de prueba, duplicado, cargado por error"
            />
          </label>
        </>
      );
    case "force":
      return (
        <>
          <h3>Imprimir sin seña</h3>
          <p className="muted">Queda registrado que lo autorizaste vos.</p>
          <label className="field">
            Motivo (opcional)
            <textarea name="note" rows={2} maxLength={500} />
          </label>
        </>
      );
    case "view":
      return null;
  }
}

/** D-198: qué pedidos del cliente se juntan en este, uno o varios. Este es el que queda. */
function GroupFields({ job }: { job: JobDetail }) {
  return (
    <>
      <h3>{groupLabel(job)}</h3>
      <div className="group-targets" role="group" aria-label="Pedidos que se juntan con este">
        {job.groupTargets.map((t, i) => (
          <label key={t.id} className="check">
            <input type="checkbox" name="from" value={t.id} autoFocus={i === 0} />
            <span>
              <b className="mono">{t.label}</b> · {when.format(new Date(t.createdAt))}
              <span className="cell-sub">
                {t.title ?? "Sin asunto"} · {t.fileCount} {t.fileCount === 1 ? "archivo" : "archivos"}
              </span>
            </span>
          </label>
        ))}
      </div>
      <p className="muted">
        Los archivos, los links, las medidas y el texto del mail de los pedidos que tildes pasan a {job.label}, que es el que queda. Los
        tildados dejan de verse en el tablero y en la app del cliente. Al cliente no le llega aviso.
      </p>
    </>
  );
}

/** El formulario del modo abierto: cotizar, error de archivo, cancelar, eliminar, imprimir sin seña, pasar a otro tablero o juntar pedidos. */
export function ModeForm({
  job,
  p,
  reasons,
}: {
  job: JobDetail;
  p: OrderPanelState;
  reasons: readonly FileErrorReason[];
}) {
  const deleting = p.mode === "delete";
  return (
    <form className="order-block order-form" onSubmit={p.submit}>
      <ModeFields mode={p.mode} job={job} reasons={reasons} />
      <div className="order-actions">
        <button type="button" className="btn btn-ghost" disabled={p.busy} onClick={p.backToView}>
          Volver
        </button>
        <button className={deleting ? "btn btn-danger" : "btn btn-primary"} disabled={p.busy}>
          {SUBMIT_LABELS[p.mode] ?? "Confirmar"}
        </button>
      </div>
    </form>
  );
}

export function HistoryBlock({ job }: { job: JobDetail }) {
  if (job.events.length === 0) return null;
  return (
    <section className="order-block">
      <h3>Historial</h3>
      <ul className="order-history">
        {job.events.map((ev) => (
          <li key={ev.id}>
            <span>
              <b>{ev.toLabel}</b>
              {ev.reason ? ` · ${ev.reason}` : ""}
              {ev.note ? ` · ${ev.note}` : ""}
            </span>
            <small className="muted">
              {when.format(new Date(ev.createdAt))}
              {ev.user ? ` · ${ev.user}` : ""}
            </small>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * "Listo para retirar" (D-125): un toque para hoy o mañana (lunes si mañana es domingo) y la hora. Para
 * otra fecha, el campo de siempre. Manda la fecha en `etaDate` como día/mes/año.
 */
function ReadyAtFields() {
  const days = pickupDays(new Date());
  const [date, setDate] = useState("");
  const [other, setOther] = useState(false);
  const [hour, setHour] = useState("");
  return (
    <div className="field">
      Listo para retirar (opcional)
      <div className="seg" role="group" aria-label="Día de retiro">
        {days.map((d) => (
          <button key={d.label} type="button" aria-pressed={!other && date === d.date} onClick={() => (setOther(false), setDate(date === d.date ? "" : d.date))}>
            {d.label}
          </button>
        ))}
        <button type="button" aria-pressed={other} onClick={() => (setOther(!other), setDate(""))}>
          Otra fecha
        </button>
      </div>
      <div className="order-two">
        {other ? (
          <label className="field">
            Fecha
            <input name="etaDate" inputMode="numeric" placeholder="día/mes/año · 24/11/2026" maxLength={10} autoComplete="off" autoFocus />
          </label>
        ) : (
          <input type="hidden" name="etaDate" value={date} />
        )}
        <label className="field">
          Hora (24 h)
          <input name="etaTime" inputMode="numeric" placeholder="18:00" maxLength={5} autoComplete="off" value={hour} onChange={(e) => setHour(typedHour(e.target.value))} />
        </label>
      </div>
    </div>
  );
}
