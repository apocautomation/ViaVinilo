import { describe, expect, it } from "vitest";
import { NAV, canOpen, navFor } from "./nav";

describe("menú del usuario de sucursal (D-133)", () => {
  it("D-133: la sucursal ve solo Producción con trabajos por cliente; el resto, el menú completo", () => {
    expect(navFor(["BRANCH"])).toEqual([{ title: "Producción", items: [expect.objectContaining({ href: "/produccion/por-cliente" })] }]);
    expect(navFor(["ATTENTION"])).toBe(NAV);
    expect(navFor(["OWNER"])).toBe(NAV);
  });

  it("D-133: la sucursal entra a los tableros y a trabajos por cliente, a nada más", () => {
    for (const path of ["/produccion", "/produccion/DTF", "/produccion/por-cliente"]) expect(canOpen(["BRANCH"], path), path).toBe(true);
    for (const path of ["/inicio", "/ventas/conversaciones", "/ventas/clientes/abc", "/configuracion", "/produccion/opciones", "/produccion/tableros", "/produccion/materiales", "/produccion-tiempos", "/produccion/DTF/x"]) {
      expect(canOpen(["BRANCH"], path), path).toBe(false);
    }
    expect(canOpen(["PRODUCTION"], "/inicio")).toBe(true);
  });
});
