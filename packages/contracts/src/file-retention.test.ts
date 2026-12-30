import { describe, expect, it } from "vitest";
import { parseFileRetentionDays } from "./file-retention";

describe("días que se guardan los archivos (D-206)", () => {
  it("D-206: sin configurar, 15 días; un valor fuera de 5 a 60 no se usa", () => {
    expect(parseFileRetentionDays(undefined)).toBe(15);
    expect([5, 7, 60].map((days) => parseFileRetentionDays({ days }))).toEqual([5, 7, 60]);
    for (const days of [0, 4, 61, "7", null]) expect(parseFileRetentionDays({ days }), String(days)).toBe(15);
  });
});
