"use client";

import { cssVariables } from "@viavinilo/ui";
import "./globals.css";
import PageError from "./error";

/** Si falla el layout principal: reemplaza toda la página, por eso lleva su propio html. */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  return (
    <html lang="es-AR">
      <head>
        <style>{cssVariables()}</style>
      </head>
      <body>
        <PageError error={error} />
      </body>
    </html>
  );
}
