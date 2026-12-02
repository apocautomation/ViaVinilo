"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { api, ApiError, clearToken, getToken, saveToken } from "../../session";
import { AuthShell, NewPasswordForm } from "../auth-parts";

/**
 * D-137: entró con la clave temporal del mail de aprobación. Antes de seguir crea la suya; la temporal
 * deja de servir y la sesión se renueva.
 */
export default function CambiarClavePage() {
  const router = useRouter();
  useEffect(() => {
    if (!getToken()) router.replace("/ingresar");
  }, [router]);

  const leave = () => {
    clearToken();
    router.replace("/ingresar");
  };

  async function save(password: string) {
    try {
      const { accessToken } = await api<{ accessToken: string }>("/app/auth/password", { method: "POST", body: JSON.stringify({ password }) });
      saveToken(accessToken);
      router.replace("/");
    } catch (e) {
      // La sesión venció: que vuelva a entrar con la clave del mail.
      if (e instanceof ApiError && e.status === 401) return leave();
      throw e;
    }
  }

  return (
    <AuthShell>
      <h1>Creá tu contraseña</h1>
      <p className="lead">Entraste con la clave temporal del mail. Elegí la tuya: es la que vas a usar desde ahora.</p>
      <NewPasswordForm onSave={save} />
      <p className="auth-foot">
        <button type="button" className="link-btn" onClick={leave}>
          Salir
        </button>
      </p>
    </AuthShell>
  );
}
