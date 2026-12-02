"use client";

import { useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from "react";
import { Eye, EyeOff, KeyRound } from "lucide-react";

/** Pantallas sin sesión (ingresar y crear la contraseña): el logo arriba y el contenido abajo. */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className="shell auth">
      <img className="auth-logo" src="/logo-mascota.svg" alt="Via Vinilo · Mayorista gráfico" />
      {children}
    </main>
  );
}

/** Campo de contraseña con el ojito para verla. */
export function PasswordInput({ show, onToggle, ...input }: { show: boolean; onToggle: () => void } & Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  return (
    <span className="password-row">
      <input {...input} type={show ? "text" : "password"} />
      <button type="button" className="icon-btn" aria-label={show ? "Ocultar contraseña" : "Mostrar contraseña"} onClick={onToggle}>
        {show ? <EyeOff size={20} /> : <Eye size={20} />}
      </button>
    </span>
  );
}

/**
 * Manda un formulario y lleva el estado del botón y del error. Si sale bien, el botón queda ocupado
 * mientras la pantalla cambia; si falla, muestra el mensaje y deja volver a intentar.
 */
export function useAuthSubmit() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(action: () => Promise<void>, fallbackError: string) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : fallbackError);
      setBusy(false);
    }
  }

  return { busy, error, setError, run };
}

/**
 * Contraseña nueva y repetida (D-049, D-137): con el link del mail o la primera vez que entra con la
 * clave temporal. Valida largo y que coincidan antes de mandarla.
 */
export function NewPasswordForm({ onSave }: { onSave: (password: string) => Promise<void> }) {
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [show, setShow] = useState(false);
  const { busy, error, setError, run } = useAuthSubmit();

  function submit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 8) return setError("La contraseña tiene que tener al menos 8 caracteres.");
    if (password !== repeat) return setError("Las dos contraseñas no coinciden.");
    void run(() => onSave(password), "No pudimos guardar la contraseña.");
  }

  return (
    <form onSubmit={submit}>
      <label className="field">
        Contraseña nueva
        <PasswordInput show={show} onToggle={() => setShow((s) => !s)} autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required />
        <small>Mínimo 8 caracteres.</small>
      </label>
      <label className="field">
        Repetila
        <input type={show ? "text" : "password"} autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} required />
      </label>
      {error && <p className="form-error">{error}</p>}
      <button className="btn btn-primary btn-block" disabled={busy}>
        <KeyRound size={18} /> {busy ? "Guardando…" : "Guardar y entrar"}
      </button>
    </form>
  );
}
