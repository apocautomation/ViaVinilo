"use client";

import { useEffect, useState } from "react";
import { reloadForNewVersion } from "@viavinilo/ui";

/**
 * Lo que se ve si una pantalla falla. D-175: si falla porque se subió una versión nueva con la pantalla
 * abierta, se recarga sola una vez.
 */
export default function PageError({ error }: { error: Error & { digest?: string } }) {
  const [reloading, setReloading] = useState(false);
  useEffect(() => {
    try {
      setReloading(reloadForNewVersion(error, { storage: sessionStorage, reload: () => location.reload(), now: Date.now() }));
    } catch {
      // Sin acceso al almacenamiento del navegador (algunas apps embebidas): no se recarga sola.
    }
  }, [error]);
  return (
    <main className="error-screen">
      {reloading ? (
        <p>Cargando la versión nueva…</p>
      ) : (
        <>
          <h1>Esta pantalla no cargó bien</h1>
          <p>Volvé a cargarla. Si sigue igual, avisanos.</p>
          <button type="button" className="btn btn-primary" onClick={() => location.reload()}>
            Volver a cargar
          </button>
        </>
      )}
    </main>
  );
}
