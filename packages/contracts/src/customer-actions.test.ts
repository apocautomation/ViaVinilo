import { describe, expect, it } from "vitest";
import {
  CUSTOMER_HIDEABLE,
  MAIL_GROUPING_STATUSES,
  isCustomerHideable,
  branchContactsSchema,
  canAddFile,
  cancelBlock,
  cancelBlockedText,
  CUSTOMER_CANCELLABLE,
  CUSTOMER_EDITABLE,
  DEFAULT_BRANCH_CONTACTS,
  FILE_OPEN_STATUSES,
  isCustomerCancellable,
  isCustomerEditable,
  jobEditSchema,
  parseSetting,
  planJobEdit,
  whatsappUrl,
} from "./customer-actions";

const contact = { whatsapp: "+5493875550100", phone: "387 555-0101" };

describe("qué puede hacer el cliente con su pedido según el estado (D-119)", () => {
  it("D-119: cancela solo en Archivo recibido, Archivo con error y Cotizado", () => {
    expect(CUSTOMER_CANCELLABLE).toEqual(["PENDING_SIGNUP", "RECEIVED", "DOWNLOADED", "PREPARED", "FILE_ERROR", "QUOTED"]);
    for (const s of CUSTOMER_CANCELLABLE) expect(cancelBlock(s)).toBeNull();
    expect(cancelBlock("CANCELLED")).toBeNull();
    expect(isCustomerCancellable("DEPOSIT_RECEIVED")).toBe(false);
  });

  it("D-159: modifica solo en 'Archivo recibido' (con el alta pendiente lo ve igual); cotizado ya no", () => {
    expect(CUSTOMER_EDITABLE).toEqual(["PENDING_SIGNUP", "RECEIVED"]);
    expect(isCustomerEditable("QUOTED")).toBe(false);
  });

  it("D-171: con el archivo ya descargado o preparado no se suman archivos: otro archivo es otro pedido", () => {
    expect(canAddFile("DOWNLOADED")).toBe(false);
    expect(canAddFile("PREPARED")).toBe(false);
  });

  it("D-177: cotizado o con seña, otro archivo es otro pedido", () => {
    expect(canAddFile("QUOTED")).toBe(false);
    expect(canAddFile("DEPOSIT_RECEIVED")).toBe(false);
    expect(FILE_OPEN_STATUSES).toEqual(["PENDING_SIGNUP", "RECEIVED", "FILE_ERROR"]);
  });

  it("D-191: otro mail se junta con el pedido solo mientras el taller no lo bajó", () => {
    expect(MAIL_GROUPING_STATUSES).toEqual(["PENDING_SIGNUP", "RECEIVED"]);
  });

  it("D-190: borra el pedido de su app solo cuando ya se entregó", () => {
    expect(CUSTOMER_HIDEABLE).toEqual(["DELIVERED"]);
    expect(isCustomerHideable("READY")).toBe(false);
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
    expect(parseSetting(undefined, branchContactsSchema, DEFAULT_BRANCH_CONTACTS)).toEqual(DEFAULT_BRANCH_CONTACTS);
    expect(parseSetting({ chile: { whatsapp: "123" } }, branchContactsSchema, DEFAULT_BRANCH_CONTACTS)).toEqual(DEFAULT_BRANCH_CONTACTS);
    const own = branchContactsSchema.parse({ ...DEFAULT_BRANCH_CONTACTS, chile: { whatsapp: "387 466-9944", phone: " 0387 431-0000 " } });
    expect(own.chile).toEqual({ whatsapp: "+5493874669944", phone: "0387 431-0000" });
    expect(branchContactsSchema.safeParse({ ...DEFAULT_BRANCH_CONTACTS, chile: { whatsapp: "123", phone: "387" } }).success).toBe(false);
  });
});

describe("el cliente modifica su pedido (D-120)", () => {
  const received = { measure: "58 x 100 cm", copies: 1, variant: { id: "v1", name: "Glitter" } };

  it("D-120: lista lo que cambió de medida, copias, material y archivo, y pide controlar el archivo otra vez", () => {
    const plan = planJobEdit(received, { widthCm: 58, heightCm: 200, copies: 3, variant: { id: "v2", name: "Dorado" }, file: { name: "logo.png", mode: "replace" }, replacedFiles: ["viejo.png"] });
    expect(plan).toEqual({
      measure: "58 x 200 cm",
      recheckFile: true,
      changes: ["Medida: 58 x 200 cm", "Copias: 3", "Opción de impresión: Dorado", "Archivo nuevo: logo.png (reemplaza a viejo.png)"],
    });
    expect(planJobEdit(received, { file: { name: "ok.pdf", mode: "add" } })).toMatchObject({ recheckFile: true, changes: ["Archivo sumado: ok.pdf"] });
  });

  it("D-120: una aclaración sola no pide otro control; lo que no cambió no cuenta", () => {
    expect(planJobEdit(received, { widthCm: 58, heightCm: 100, copies: 1, variant: received.variant, note: "que el fondo sea blanco" })).toEqual({
      measure: null,
      recheckFile: false,
      changes: ["Aclaración: que el fondo sea blanco"],
    });
    expect(planJobEdit(received, {}).changes).toEqual([]);
  });

  it("D-120: el formulario valida medidas, copias y que el archivo diga si reemplaza o se suma", () => {
    expect(jobEditSchema.parse({ widthCm: "58", heightCm: "100,5", copies: "2", note: " x ", fileMode: "add" })).toEqual({ widthCm: 58, heightCm: 100.5, copies: 2, note: "x", fileMode: "add" });
    expect(jobEditSchema.safeParse({ widthCm: "58" }).success).toBe(false);
    expect(jobEditSchema.safeParse({ copies: "0" }).success).toBe(false);
  });
});
