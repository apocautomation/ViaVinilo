"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { api, saveToken } from "../../../session";
import { AuthShell, NewPasswordForm } from "../../auth-parts";

/** El cliente llega desde el link del mail y crea su contraseña (D-049). Queda con la sesión iniciada. */
export default function CrearClavePage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();

  async function save(password: string) {
    const { accessToken } = await api<{ accessToken: string }>("/app/auth/activation/complete", {
      method: "POST",
      body: JSON.stringify({ token, password }),
    });
    saveToken(accessToken);
    router.replace("/");
  }

  return (
    <AuthShell>
      <h1>Creá tu contraseña</h1>
      <p className="lead">Después vas a entrar con tu email o tu celular y esta contraseña.</p>
      <NewPasswordForm onSave={save} />
      <p className="auth-foot">
        ¿El link venció? <Link href="/activar">Pedí uno nuevo</Link>
      </p>
    </AuthShell>
  );
}
