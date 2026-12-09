/**
 * D-175: después de subir una versión nueva, una pantalla que ya estaba abierta pide partes de la versión
 * anterior que ya no existen y Next muestra un error hasta que se recarga a mano. Se recarga sola, una
 * vez: si vuelve a fallar enseguida, se muestra el error para no quedar recargando sin fin.
 */
const STALE = /ChunkLoadError|Loading (CSS )?chunk [\w-]+ failed|Failed to fetch dynamically imported module|error loading dynamically imported module/i;
const KEY = "vv.reloaded-for-version";
const RETRY_MS = 60_000;

export const isStaleVersionError = (error: { name?: string; message?: string }): boolean =>
  STALE.test(`${error.name ?? ""} ${error.message ?? ""}`);

/** true si recargó la pantalla; false si no corresponde o ya se probó hace un rato. */
export function reloadForNewVersion(
  error: { name?: string; message?: string },
  env: { storage: { getItem(key: string): string | null; setItem(key: string, value: string): void }; reload: () => void; now: number },
): boolean {
  if (!isStaleVersionError(error)) return false;
  const last = Number(env.storage.getItem(KEY) ?? 0);
  if (env.now - last < RETRY_MS) return false;
  env.storage.setItem(KEY, String(env.now));
  env.reload();
  return true;
}
