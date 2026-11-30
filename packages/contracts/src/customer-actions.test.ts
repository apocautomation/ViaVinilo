import { describe, expect, it } from "vitest";
import { alertSettingsSchema, DEFAULT_ALERT_SETTINGS } from "./admin";
import { cancelBlock, cancelBlockedText, CUSTOMER_EDITABLE, whatsappUrl } from "./customer-actions";

const contact = { whatsapp: "+5493875550100", phone: "387 555-0101" };

describe("qué puede hacer el cliente con su pedido según el estado (D-119)", () => {
  it("D-119: cancela y modifica solo en Archivo recibido, Archivo con error y Cotizado", () => {
    expect(CUSTOMER_EDITABLE).toEqual(["PENDING_SIGNUP", "RECEIVED", "FILE_ERROR", "QUOTED"]);
    for (const s of CUSTOMER_EDITABLE) expect(cancelBlock(s)).toBeNull();
    expect(cancelBlock("CANCELLED")).toBeNull();
  });

  it("D-119: con la seña paga lo manda al WhatsApp de la sucursal", () => {
    expect(cancelBlock("DEPOSIT_RECEIVED")).toBe("DEPOSIT");
    expect(cancelBlockedText("DEPOSIT", contact)).toBe("Este pedido ya tiene la seña paga. Para cancelarlo escribinos por WhatsApp al 387 555-0100.");
    expect(whatsappUrl(contact)).toBe("https://wa.me/5493875550100");
  });

  it("D-119: impreso o en calandra dice que ya está en impresión y que llame", () => {
    expect(cancelBlock("PRINTED")).toBe("PRINTING");
    expect(cancelBlock("CALENDERING")).toBe("PRINTING");
    expect(cancelBlockedText("PRINTING", contact)).toBe("Tu pedido ya está en impresión y no se puede cancelar desde acá. Si necesitás frenarlo, llamanos al 387 555-0101.");
  });

  it("D-119: listo o entregado dice que ya está hecho", () => {
    expect(cancelBlock("READY")).toBe("DONE");
    expect(cancelBlock("DELIVERED")).toBe("DONE");
    expect(cancelBlockedText("DONE", contact)).toBe("Tu pedido ya está hecho, así que no se puede cancelar.");
  });

  it("D-119: el contacto de cada sucursal está en Configuración, con uno provisorio hasta que lo cargue el dueño", () => {
    const parsed = alertSettingsSchema.parse({ unansweredMinutes: 30, unquotedHours: 4, pendingSignupHours: 24 });
    expect(parsed.branchContacts).toEqual(DEFAULT_ALERT_SETTINGS.branchContacts);
    expect(Object.keys(parsed.branchContacts)).toEqual(["chile", "san-juan"]);
    const own = alertSettingsSchema.parse({ ...DEFAULT_ALERT_SETTINGS, branchContacts: { ...DEFAULT_ALERT_SETTINGS.branchContacts, chile: { whatsapp: "387 466-9944", phone: " 0387 431-0000 " } } });
    expect(own.branchContacts.chile).toEqual({ whatsapp: "+5493874669944", phone: "0387 431-0000" });
    const bad = { ...DEFAULT_ALERT_SETTINGS, branchContacts: { ...DEFAULT_ALERT_SETTINGS.branchContacts, chile: { whatsapp: "123", phone: "387" } } };
    expect(alertSettingsSchema.safeParse(bad).success).toBe(false);
  });
});
