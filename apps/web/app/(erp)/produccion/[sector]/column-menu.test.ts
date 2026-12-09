import { describe, expect, it } from "vitest";
import { menuPosition } from "./column-menu";

describe("D-169: el menú ⋮ entra entero en la pantalla", () => {
  const screen = { width: 1280, height: 720 };
  it("D-169: se abre alineado al botón; contra un borde, se corre para adentro", () => {
    expect(menuPosition({ top: 74, right: 600, bottom: 100 }, screen)).toEqual({ left: 370, top: 106 });
    expect(menuPosition({ top: 74, right: 1278, bottom: 100 }, screen)).toEqual({ left: 1042, top: 106 });
    expect(menuPosition({ top: 74, right: 40, bottom: 100 }, screen)).toEqual({ left: 8, top: 106 });
  });
  it("D-169: con el botón abajo de la pantalla, abre para arriba", () => {
    expect(menuPosition({ top: 600, right: 600, bottom: 626 }, screen)).toEqual({ left: 370, bottom: 126 });
  });
});
