"use client";

import { ExternalLink, Link2 } from "lucide-react";
import { parseMailBody } from "@viavinilo/contracts";

/**
 * Texto de un mail ordenado (D-057): lo que escribió el cliente, los links (Drive, WeTransfer…) como
 * lista con el nombre del archivo, y lo citado del mail anterior plegado. Se usa en Conversaciones y en
 * el panel del pedido.
 */
export function MailBody({ body, className = "bubble-body", showLinks = true }: { body: string; className?: string; showLinks?: boolean }) {
  const p = parseMailBody(body);
  return (
    <>
      {p.text && <div className={className}>{p.text}</div>}
      {showLinks && p.links.length > 0 && (
        <div className="mail-links">
          {p.links.map((l) => (
            <a key={l.url} href={l.url} target="_blank" rel="noreferrer" className="file-att" title={l.url}>
              <Link2 size={15} aria-hidden />
              <span>{l.label}</span>
              <ExternalLink size={13} aria-hidden className="muted" />
            </a>
          ))}
        </div>
      )}
      {p.quoted && (
        <details className="mail-quoted">
          <summary>{p.quotedFrom?.endsWith("@viavinilo.com") ? "Ver la respuesta automática de Via Vinilo" : "Ver el mensaje anterior"}</summary>
          <div className={className}>{p.quoted}</div>
        </details>
      )}
    </>
  );
}
