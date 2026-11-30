"use client";

import { useState } from "react";
import { MessageCircle, Phone, X } from "lucide-react";
import type { AppOrder } from "@viavinilo/contracts";

/**
 * D-119: el pedido ya no se cancela desde la app. Al tocar "Cancelar este pedido" le decimos por qué y,
 * según el caso, el WhatsApp (seña paga) o el teléfono (en impresión) de la sucursal.
 */
export function CancelBlocked({ blocked }: { blocked: NonNullable<AppOrder["cancelBlocked"]> }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button className="btn btn-ghost btn-block" onClick={() => setOpen(true)}>
        <X size={18} /> Cancelar este pedido
      </button>
    );
  }
  return (
    <section className="card card-pad" style={{ display: "grid", gap: 12 }}>
      <span>{blocked.text}</span>
      {blocked.whatsappUrl && (
        <a className="btn btn-primary btn-block" href={blocked.whatsappUrl} target="_blank" rel="noreferrer">
          <MessageCircle size={18} /> Escribir por WhatsApp
        </a>
      )}
      {blocked.phone && (
        <a className="btn btn-primary btn-block" href={`tel:${blocked.phone.replace(/[^\d+]/g, "")}`}>
          <Phone size={18} /> Llamar al {blocked.phone}
        </a>
      )}
      <button className="btn btn-ghost btn-block" onClick={() => setOpen(false)}>
        Listo
      </button>
    </section>
  );
}
