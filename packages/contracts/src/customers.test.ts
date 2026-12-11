import { describe, expect, it } from "vitest";
import { customerSearchText, normalizeEmail, normalizePhone, normalizeSearch } from "./contact";

describe("búsqueda", () => {
  it("ignora tildes, mayúsculas y espacios de más", () => {
    expect(normalizeSearch("  José   NÚÑEZ ")).toBe("jose nunez");
    expect(customerSearchText({ firstName: "María", lastName: "López" })).toBe("maria lopez");
    expect(customerSearchText({ firstName: null, lastName: null })).toBe("");
  });
});
import { createCustomerSchema, missingFieldsForApproval, needsSenderIdentity, senderIdentitySchema, signupRequestSchema } from "./customers";

describe("normalización de contacto", () => {
  it("el email se guarda en minúsculas y sin espacios", () => {
    expect(normalizeEmail("  Juan.Perez@Gmail.COM ")).toBe("juan.perez@gmail.com");
  });

  it("I-12: el mismo celular de Salta escrito de distintas formas da el mismo +549…", () => {
    for (const input of [
      "387 466-9944",
      "3874669944",
      "0387 15 466-9944",
      "387 15 466-9944",
      "+54 9 387 466-9944",
      "+54 387 466-9944",
    ]) {
      expect(normalizePhone(input)).toBe("+5493874669944");
    }
  });

  it("un número de otro país no se toca", () => {
    expect(normalizePhone("+34 612 345 678")).toBe("+34612345678");
  });

  it("un teléfono inválido devuelve null", () => {
    expect(normalizePhone("123")).toBeNull();
    expect(normalizePhone("hola")).toBeNull();
  });
});

describe("alta de cliente", () => {
  const valid = {
    firstName: "Juan",
    lastName: "Pérez",
    dni: "30.123.456",
    emails: ["Juan@Example.com"],
    phones: ["387 466-9944"],
  };

  it("normaliza DNI, emails y teléfonos", () => {
    const parsed = createCustomerSchema.parse(valid);
    expect(parsed.dni).toBe("30123456");
    expect(parsed.emails).toEqual(["juan@example.com"]);
    expect(parsed.phones).toEqual(["+5493874669944"]);
  });

  it("actualización §2.1: exige nombre, apellido, DNI, email y teléfono", () => {
    expect(createCustomerSchema.safeParse({ ...valid, emails: [] }).success).toBe(false);
    expect(createCustomerSchema.safeParse({ ...valid, phones: [] }).success).toBe(false);
    expect(createCustomerSchema.safeParse({ ...valid, dni: "12" }).success).toBe(false);
    expect(createCustomerSchema.safeParse({ ...valid, firstName: " " }).success).toBe(false);
  });

  it("actualización §2.1: indica qué falta para aprobar un alta pendiente", () => {
    expect(
      missingFieldsForApproval({ firstName: null, lastName: "Pérez", dni: null, cuit: null, emailCount: 1, phoneCount: 0 }),
    ).toEqual(["nombre", "DNI o CUIT", "teléfono"]);
    expect(
      missingFieldsForApproval({ firstName: "Juan", lastName: "Pérez", dni: "30123456", cuit: null, emailCount: 1, phoneCount: 1 }),
    ).toEqual([]);
  });

  it("D-137: un alta pedida desde la app se aprueba con el CUIT de la empresa, sin DNI", () => {
    expect(missingFieldsForApproval({ firstName: "Juan", lastName: "Pérez", dni: null, cuit: "20123456786", emailCount: 1, phoneCount: 1 })).toEqual([]);
  });

  it("D-137: el alta desde la app pide nombre, apellido, empresa, CUIT, teléfono y email válidos", () => {
    const valid = { firstName: "Juan", lastName: "Pérez", businessName: "Remeras Salta", cuit: "20-12345678-6", phone: "387 412-3456", email: "Juan@Remeras.test" };
    const ok = signupRequestSchema.safeParse(valid);
    expect(ok.success && ok.data).toMatchObject({ cuit: "20123456786", phone: "+5493874123456", email: "juan@remeras.test" });
    for (const bad of [{ cuit: "20-12345678-0" }, { phone: "12" }, { email: "no-es-mail" }, { businessName: " " }, { lastName: "" }]) {
      expect(signupRequestSchema.safeParse({ ...valid, ...bad }).success, JSON.stringify(bad)).toBe(false);
    }
  });
});

describe("ficha del cliente (D-038)", () => {
  it("D-038: el CUIT se guarda sin guiones y exige el dígito verificador", async () => {
    const { cuitSchema, isValidCuit } = await import("./customers");
    expect(cuitSchema.parse("33-69345023-9")).toBe("33693450239");
    expect(isValidCuit("30-50001091-2")).toBe(true);
    expect(isValidCuit("30-50001091-3")).toBe(false);
    expect(isValidCuit("2012345678")).toBe(false);
  });

  it("D-038: los datos fiscales son opcionales en el alta y un CUIT vacío no se guarda", () => {
    const base = {
      firstName: "Ana",
      lastName: "Gómez",
      dni: "30111222",
      emails: ["ana@x.test"],
      phones: ["387 466-9944"],
    };
    expect(createCustomerSchema.parse(base).cuit).toBeUndefined();
    const withEmptyCuit = createCustomerSchema.parse({ ...base, cuit: "", businessName: "  " });
    expect(withEmptyCuit.cuit).toBeUndefined();
    expect(withEmptyCuit.businessName).toBeUndefined();
    expect(createCustomerSchema.safeParse({ ...base, cuit: "20-11111111-1" }).success).toBe(false);
  });
});

describe("D-167: quién envía el trabajo", () => {
  it("D-167: pide nombre, apellido y la empresa o marca", () => {
    const r = senderIdentitySchema.safeParse({ firstName: "Ana", lastName: "Paz", businessName: "", noBusinessName: false });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toBe("Poné tu empresa o marca, o marcá que no tenés");
  });

  it("D-167: con «No tengo» la marca queda vacía aunque haya escrito algo", () => {
    const r = senderIdentitySchema.parse({ firstName: " Ana ", lastName: "Paz", businessName: "x", noBusinessName: true });
    expect(r).toEqual({ firstName: "Ana", lastName: "Paz", businessName: null, noBusinessName: true });
  });

  it("D-183: lo que arma la app con «No tengo» (marca null) lo acepta la API, que lo vuelve a validar", () => {
    const fromApp = senderIdentitySchema.parse({ firstName: "Ana", lastName: "Paz", businessName: "", noBusinessName: true });
    expect(senderIdentitySchema.safeParse(fromApp).success).toBe(true);
    expect(senderIdentitySchema.safeParse({ ...fromApp, noBusinessName: false }).success).toBe(false);
  });

  it("D-167: sin nombre no se puede enviar", () => {
    expect(senderIdentitySchema.safeParse({ firstName: "", lastName: "Paz", businessName: "Taller Norte", noBusinessName: false }).success).toBe(false);
  });

  it("D-167: falta pedir los datos si no hay nombre o si no dijo nada de la marca", () => {
    expect(needsSenderIdentity({ firstName: "Ana", lastName: "Paz", businessName: "Taller Norte", noBusinessName: false })).toBe(false);
    expect(needsSenderIdentity({ firstName: "Ana", lastName: "Paz", businessName: null, noBusinessName: true })).toBe(false);
    expect(needsSenderIdentity({ firstName: "Ana", lastName: "Paz", businessName: null, noBusinessName: false })).toBe(true);
    expect(needsSenderIdentity({ firstName: null, lastName: null, businessName: "Taller Norte", noBusinessName: false })).toBe(true);
  });
});
