import { describe, expect, it } from "vitest";
import { isStaleVersionError, reloadForNewVersion } from "./stale-version";

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe("D-175: pantalla abierta de una versión anterior", () => {
  it("D-175: reconoce que faltan partes de la versión anterior; otros errores no", () => {
    expect(isStaleVersionError({ name: "ChunkLoadError", message: "Loading chunk 123 failed." })).toBe(true);
    expect(isStaleVersionError({ message: "Failed to fetch dynamically imported module: /_next/x.js" })).toBe(true);
    expect(isStaleVersionError({ name: "TypeError", message: "x is undefined" })).toBe(false);
  });

  it("D-175: recarga una vez; si falla de nuevo enseguida, no vuelve a recargar", () => {
    const storage = memory();
    let reloads = 0;
    const env = (now: number) => ({ storage, reload: () => reloads++, now });
    const err = { name: "ChunkLoadError", message: "Loading chunk 9 failed." };
    expect(reloadForNewVersion(err, env(1_000_000))).toBe(true);
    expect(reloadForNewVersion(err, env(1_010_000))).toBe(false);
    expect(reloadForNewVersion(err, env(1_100_000))).toBe(true);
    expect(reloads).toBe(2);
    expect(reloadForNewVersion({ message: "otro" }, env(2_000_000))).toBe(false);
  });
});
