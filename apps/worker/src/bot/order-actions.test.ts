import { describe, expect, it } from "vitest";
import { cancelAnswer, editAnswer } from "./order-actions";
import type { BotJob } from "./prompt";

const job = (label: string, status: string, cancelBlocked: string | null): BotJob => ({
  label,
  sector: "DTF Textil",
  status,
  description: null,
  quotedAmount: null,
  depositRequired: false,
  depositPaid: false,
  estimatedReadyAt: null,
  createdAt: new Date(),
  cancelBlocked,
});
const quoted = job("VV-000051", "Cotizado", null);
const printed = job("VV-000052", "Imprimiendo", "Tu pedido ya está en impresión y no se puede cancelar desde acá. Si necesitás frenarlo, llamanos al 387 000-0002.");

describe("el bot y los pedidos de cancelar (D-119)", () => {
  it("D-119: si el pedido se puede cancelar, le dice cómo hacerlo en la app (el bot no cancela solo)", () => {
    expect(cancelAnswer("quiero cancelar el pedido", [quoted])).toBe(
      'El pedido VV-000051 lo podés cancelar vos desde la app: entrá a Pedidos, abrí el VV-000051 y tocá "Cancelar este pedido". Ahí te pide que lo confirmes.',
    );
  });

  it("D-119: si ya no se puede, le dice por qué y a quién recurrir", () => {
    expect(cancelAnswer("anulen el vv-52 porfa", [quoted, printed])).toBe(`VV-000052: ${printed.cancelBlocked}`);
  });

  it("D-119: un pedido ya cancelado lo dice; sin saber cuál, o sin pedidos en curso, lo ve una persona", () => {
    expect(cancelAnswer("cancelar el pedido 53", [job("VV-000053", "Cancelado", null)])).toBe("El pedido VV-000053 ya está cancelado.");
    expect(cancelAnswer("quiero cancelar", [quoted, job("VV-000054", "Archivo recibido", null)])).toBeNull();
    expect(cancelAnswer("quiero cancelar", [])).toBeNull();
    // Sin el dato de la API (un pedido armado en otra parte), no se afirma nada.
    expect(cancelAnswer("quiero cancelar", [{ ...quoted, cancelBlocked: undefined }])).toBeNull();
  });

  it("D-119: un mensaje que no pide cancelar no lo toca", () => {
    expect(cancelAnswer("¿cómo va mi pedido?", [quoted])).toBeNull();
    // Pagar el saldo o preguntar por qué figura cancelado no es pedir cancelar.
    expect(cancelAnswer("ya cancelé el saldo, te mando el comprobante", [quoted])).toBeNull();
    expect(cancelAnswer("¿por qué mi pedido figura cancelado?", [quoted])).toBeNull();
  });
});

describe("el bot y los pedidos de cambiar (D-120)", () => {
  const received = { ...job("VV-000051", "Archivo recibido", null), canEdit: true };

  it("D-120: si el pedido se puede modificar, le dice cómo hacerlo en la app", () => {
    expect(editAnswer("quiero cambiar la medida del pedido", [received])).toBe(
      'El pedido VV-000051 lo podés modificar vos desde la app: entrá a Pedidos, abrí el VV-000051 y tocá "Modificar este pedido". Ahí cambiás la medida, las copias, la opción de impresión o el archivo.',
    );
    expect(editAnswer("puedo modificar el vv 51?", [received, printed])).toMatch(/^El pedido VV-000051 lo podés modificar/);
  });

  it("D-159: cotizado o en producción ya no se modifica desde la app: lo ve una persona", () => {
    expect(editAnswer("quiero cambiar la medida del pedido", [{ ...quoted, canEdit: false }])).toBeNull();
    expect(editAnswer("quiero cambiar el pedido", [printed])).toBeNull();
  });

  it("D-120: si no se sabe cuál, lo ve una persona", () => {
    expect(editAnswer("quiero cambiar el pedido", [received, { ...job("VV-000054", "Archivo recibido", null), canEdit: true }])).toBeNull();
    // Cambiar de sucursal no es modificar el pedido: sigue yendo a un asesor.
    expect(editAnswer("quiero cambiar de sucursal", [received])).toBeNull();
  });
});
