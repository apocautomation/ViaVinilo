import { describe, expect, it } from "vitest";
import { askedFileText } from "./ask-file";

describe("D-176: pedirle el archivo corregido", () => {
  it("D-176: dice por dónde le llegó", () => {
    expect(askedFileText({ app: true, mail: true })).toBe("Le pedimos el archivo corregido por la app y por mail, con el motivo del error.");
    expect(askedFileText({ app: false, mail: true })).toBe("Le pedimos el archivo corregido por mail, con el motivo del error.");
  });
});
