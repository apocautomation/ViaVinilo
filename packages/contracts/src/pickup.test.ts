import { describe, expect, it } from "vitest";
import { appUploadSchema } from "./files";
import { defaultPickupBranch, destinationLabel, detectPickupBranch, jobDestination } from "./pickup";

describe("sucursal de retiro (D-083)", () => {
  it("D-083: lee del mail dónde quiere retirar el cliente", () => {
    expect(detectPickupBranch("Hola, 58 x 100 cm. Retiro en la San Juan, gracias")).toBe("san-juan");
    expect(detectPickupBranch("lo paso a buscar por la Chile mañana")).toBe("chile");
    expect(detectPickupBranch("RETIRO EN SUCURSAL CENTRO")).toBe("san-juan");
    expect(detectPickupBranch("Retiramos en Av. Chile")).toBe("chile");
  });

  it("D-083: la dirección de una firma no alcanza, y si nombra las dos sucursales no se adivina", () => {
    expect(detectPickupBranch("Saludos. Via Vinilo, Av. Chile 1822, Salta")).toBeNull();
    expect(detectPickupBranch("58 x 100 cm, 2 copias")).toBeNull();
    expect(detectPickupBranch("Retiro en la San Juan o si no retiro en la Chile")).toBeNull();
  });

  it("D-201: toma la sucursal cuando «retiro» va justo después del nombre", () => {
    expect(detectPickupBranch("Medida: 58 x 100 cm\r\nSucursal: San Juan Retiro\r\nCopias: 2")).toBe("san-juan");
    expect(detectPickupBranch("Av. Chile, retiro el jueves")).toBe("chile");
  });

  it("D-201: toma la sucursal del renglón «Sucursal: X»", () => {
    expect(detectPickupBranch("Nombre: Juana Pérez\nSucursal: Av. Chile\nCopias: 1")).toBe("chile");
    expect(detectPickupBranch("SUCURSAL DE RETIRO: la San Juan")).toBe("san-juan");
    expect(detectPickupBranch("Sucursal - san juan")).toBe("san-juan");
  });

  it("D-201: una dirección, una firma o una frase común con el nombre sigue sin alcanzar", () => {
    expect(detectPickupBranch("Calle San Juan 123, Salta")).toBeNull();
    expect(detectPickupBranch("Sucursal: Av. Chile 1822, Salta")).toBeNull();
    expect(detectPickupBranch("Saludos.\nFulano Gómez\nSan Juan 450 - Salta")).toBeNull();
    expect(detectPickupBranch("Trabajo en la sucursal San Juan del banco")).toBeNull();
    expect(detectPickupBranch("Fulano Gómez\nBanco Ejemplo\nSucursal: Centro")).toBeNull();
    expect(detectPickupBranch("estuve en el centro buscando precios")).toBeNull();
    expect(detectPickupBranch("hola, soy de Chile, busco vinilo")).toBeNull();
    expect(detectPickupBranch("Sucursal: San Juan Retiro\nRetiro en la Chile")).toBeNull();
  });

  it("D-083: sin elección, cada servicio se retira donde se produce", () => {
    expect(defaultPickupBranch("DTF")).toBe("san-juan");
    expect(defaultPickupBranch("TPU")).toBe("san-juan");
    expect(defaultPickupBranch("LATEX")).toBe("chile");
    expect(defaultPickupBranch("SUBLIMACION")).toBe("chile");
  });

  it("D-083: la app manda la sucursal elegida; una app vieja que no la manda sigue andando", () => {
    expect(appUploadSchema.parse({ sector: "DTF", pickupBranch: "chile" }).pickupBranch).toBe("chile");
    expect(appUploadSchema.parse({ sector: "DTF" }).pickupBranch).toBeUndefined();
    expect(appUploadSchema.safeParse({ sector: "DTF", pickupBranch: "tucuman" }).success).toBe(false);
  });
});

describe("color del pedido en el tablero (D-162)", () => {
  it("D-162: un pedido marcado para envío va como Envío; si no, por la sucursal donde retira o donde se produce", () => {
    expect(jobDestination({ shipping: true, pickupBranch: "chile", sectorCode: "DTF" })).toBe("envio");
    expect(jobDestination({ shipping: false, pickupBranch: "chile", sectorCode: "DTF" })).toBe("chile");
    expect(jobDestination({ shipping: false, pickupBranch: null, sectorCode: "DTF" })).toBe("san-juan");
    expect(jobDestination({ shipping: false, pickupBranch: null, sectorCode: "LATEX" })).toBe("chile");
  });

  it("D-162: la etiqueta dice Envío, dónde eligió retirar el cliente o la sucursal donde se produce", () => {
    expect(destinationLabel({ destination: "envio", pickupBranch: "chile" })).toBe("Envío");
    expect(destinationLabel({ destination: "chile", pickupBranch: "chile" })).toBe("Retira en Av. Chile");
    expect(destinationLabel({ destination: "san-juan", pickupBranch: null })).toBe("San Juan");
  });
});
