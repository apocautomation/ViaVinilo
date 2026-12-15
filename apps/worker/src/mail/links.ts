import { WETRANSFER_DOWNLOAD_PATH } from "../links/download";

/**
 * Links de servicios para mandar archivos pesados. En la E1 se guardan en la orden y no se
 * descargan solos (SPEC E1.1).
 */
const TRANSFER_HOSTS = [
  "wetransfer.com",
  "we.tl",
  "drive.google.com",
  "docs.google.com",
  "dropbox.com",
  "db.tt",
  "mega.nz",
  "1drv.ms",
  "onedrive.live.com",
  "transfernow.net",
  "smash.gg",
  "fromsmash.com",
  // D-189: Transfer.it (de MEGA) y SwissTransfer, que también usan los clientes.
  "transfer.it",
  "swisstransfer.com",
];

const URL_RE = /https?:\/\/[^\s<>"')\]]+/gi;

/**
 * D-157: de wetransfer.com sirve solo la página de una transferencia; los demás links del aviso (ayuda,
 * cuenta, explorar) son del pie. Se guarda sin los parámetros de seguimiento, que cambian en cada botón
 * del mismo aviso. El link corto we.tl se guarda tal cual.
 */
function transferLink(url: URL): string | null {
  const host = url.hostname;
  if (!TRANSFER_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) return null;
  if (host !== "wetransfer.com" && !host.endsWith(".wetransfer.com")) return url.toString();
  return WETRANSFER_DOWNLOAD_PATH.test(url.pathname) ? `${url.origin}${url.pathname}` : null;
}

export function extractTransferLinks(...texts: (string | undefined)[]): string[] {
  const links = new Set<string>();
  for (const text of texts) {
    if (!text) continue;
    for (const match of text.matchAll(URL_RE)) {
      // En el HTML del mail los "&" vienen escritos "&amp;".
      const url = match[0].replace(/&amp;/g, "&").replace(/[.,;:]+$/, "");
      try {
        const kept = transferLink(new URL(url));
        if (kept) links.add(kept);
      } catch {
        // URL mal formada: se ignora
      }
    }
  }
  return [...links];
}
