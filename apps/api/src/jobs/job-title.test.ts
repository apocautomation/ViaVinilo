import { describe, expect, it } from "vitest";
import { jobTitle } from "./job-title";

const files = (...names: string[]) => names.map((filename) => ({ filename }));

describe("nombre del pedido (D-158)", () => {
  it("D-158: sin asunto, el pedido se nombra con sus archivos", () => {
    expect(jobTitle({ description: null, files: files("Logo Remera Club.pdf", "espalda.pdf") })).toBe("Logo Remera Club.pdf, espalda.pdf");
    expect(jobTitle({ description: "", files: files("logo.pdf") })).toBe("logo.pdf");
  });

  it("D-158: con muchos archivos nombra los tres primeros y cuenta el resto", () => {
    expect(jobTitle({ description: null, files: files("a.pdf", "b.pdf", "c.pdf", "d.pdf", "e.pdf") })).toBe("a.pdf, b.pdf, c.pdf y 2 más");
  });

  it("D-158: el asunto manda sobre el archivo, y sin ninguno de los dos no inventa nada", () => {
    expect(jobTitle({ description: "Lona 3 metros", files: files("lona.pdf") })).toBe("Lona 3 metros");
    expect(jobTitle({ description: null, files: [] })).toBeNull();
  });
});
