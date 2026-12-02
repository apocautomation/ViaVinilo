"use client";

import Link from "next/link";
import { useState, type FormEvent, type HTMLAttributes } from "react";
import { MailCheck, UserPlus } from "lucide-react";
import { signupRequestSchema, type SignupForm } from "@viavinilo/contracts";
import { api } from "../../session";
import { AuthShell, useAuthSubmit } from "../auth-parts";

type Form = SignupForm;
interface Field {
  key: keyof Form;
  label: string;
  autoComplete: string;
  type?: "email";
  inputMode?: HTMLAttributes<HTMLInputElement>["inputMode"];
  placeholder?: string;
}

const FIELDS: Field[] = [
  { key: "firstName", label: "Nombre", autoComplete: "given-name" },
  { key: "lastName", label: "Apellido", autoComplete: "family-name" },
  { key: "businessName", label: "Empresa o marca", autoComplete: "organization" },
  { key: "cuit", label: "CUIT de la empresa", autoComplete: "off", inputMode: "numeric", placeholder: "20-12345678-9" },
  { key: "phone", label: "Teléfono", autoComplete: "tel", inputMode: "tel", placeholder: "387 412-3456" },
  { key: "email", label: "Email", autoComplete: "email", type: "email", inputMode: "email", placeholder: "tu@email.com" },
];
const EMPTY: Form = { firstName: "", lastName: "", businessName: "", cuit: "", phone: "", email: "" };

/**
 * D-137: el cliente pide el alta con sus datos. Queda pendiente hasta que un asesor la aprueba; al
 * aprobarla le llega un mail con su usuario y una clave temporal.
 */
export default function AltaPage() {
  const [form, setForm] = useState<Form>(EMPTY);
  /** El email ya normalizado, para mostrarlo al terminar. */
  const [sentTo, setSentTo] = useState("");
  const { busy, error, setError, run } = useAuthSubmit();

  function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = signupRequestSchema.safeParse(form);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Revisá los datos.");
    void run(async () => {
      await api("/app/auth/signup", { method: "POST", body: JSON.stringify(form) });
      setSentTo(parsed.data.email);
    }, "No pudimos mandar el pedido de alta.");
  }

  if (sentTo) {
    return (
      <AuthShell>
        <div className="done-ico">
          <MailCheck size={34} aria-hidden />
        </div>
        <h1>¡Listo, recibimos tus datos!</h1>
        <p className="lead">
          Cuando un asesor apruebe tu alta, te llega un mail a <strong>{sentTo}</strong> con tu usuario y una
          clave temporal para entrar. Si ya eras cliente con ese email, entrá directo o creá tu contraseña.
        </p>
        <Link href="/ingresar" className="btn btn-primary btn-block">
          Ir a ingresar
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <h1>Pedí tu alta</h1>
      <p className="lead">Completá tus datos. Un asesor revisa el alta y te llega un mail para entrar a la app.</p>
      <form onSubmit={submit}>
        {FIELDS.map((f) => (
          <label key={f.key} className="field">
            {f.label}
            <input
              autoComplete={f.autoComplete}
              inputMode={f.inputMode}
              placeholder={f.placeholder}
              type={f.type ?? "text"}
              value={form[f.key]}
              onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
              required
            />
          </label>
        ))}
        {error && <p className="form-error">{error}</p>}
        <button className="btn btn-primary btn-block" disabled={busy}>
          <UserPlus size={18} /> {busy ? "Enviando…" : "Pedir el alta"}
        </button>
      </form>
      <p className="auth-foot">
        ¿Ya sos cliente? <Link href="/ingresar">Ingresá</Link>
      </p>
    </AuthShell>
  );
}
