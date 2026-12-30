import { describe, expect, it } from "vitest";
import { NAV, canOpen, navFor } from "./nav";

describe("menú del usuario de sucursal (D-133)", () => {
  it("D-133: la sucursal ve trabajos por cliente y, desde D-203, clientes; el resto, el menú completo", () => {
    expect(navFor(["BRANCH"]).map((s) => [s.title, s.items.map((i) => i.href)])).toEqual([
      ["Ventas", ["/ventas/clientes"]],
      ["Producción", ["/produccion/por-cliente"]],
    ]);
    expect(navFor(["ATTENTION"])).toBe(NAV);
    expect(navFor(["OWNER"])).toBe(NAV);
  });

  it("D-203: la sucursal entra a la lista de clientes y a cada ficha", () => {
    for (const path of ["/ventas/clientes", "/ventas/clientes/abc"]) expect(canOpen(["BRANCH"], path), path).toBe(true);
  });

  it("D-133: la sucursal entra a los tableros y a trabajos por cliente, a nada más", () => {
    for (const path of ["/produccion", "/produccion/DTF", "/produccion/por-cliente"]) expect(canOpen(["BRANCH"], path), path).toBe(true);
    for (const path of ["/inicio", "/ventas/conversaciones", "/ventas/clientes/nuevo", "/ventas/clientes/unir", "/ventas/clientes/abc/x", "/configuracion", "/produccion/opciones", "/produccion/tableros", "/produccion/materiales", "/produccion-tiempos", "/produccion/DTF/x"]) {
      expect(canOpen(["BRANCH"], path), path).toBe(false);
    }
    expect(canOpen(["PRODUCTION"], "/inicio")).toBe(true);
  });
});
