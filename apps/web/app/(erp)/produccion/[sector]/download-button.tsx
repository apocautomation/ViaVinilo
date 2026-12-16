import { Check, Download } from "lucide-react";

/** D-193: el botón de descarga queda en verde cuando el archivo ya se bajó. Se puede bajar de nuevo. */
export function DownloadButton({ downloaded, label = "Descargar", small = false, onClick }: { downloaded: boolean; label?: string; small?: boolean; onClick: () => void }) {
  const [Icon, text, kind] = downloaded ? [Check, "Descargado", "btn-soft"] : [Download, label, "btn-ghost"];
  return (
    <button type="button" className={`btn ${kind}${small ? " btn-sm" : ""}`} onClick={onClick} title={downloaded ? "Ya se descargó. Tocá para bajarlo de nuevo." : undefined}>
      <Icon size={14} aria-hidden /> {text}
    </button>
  );
}
