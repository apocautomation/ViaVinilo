/** Un aviso de la campanita como lo manda la API (D-067, D-128). */
export interface Notice {
  kind: string;
  level: "urgent" | "normal";
  title: string;
  detail: string;
  href: string;
  count: number;
  /** Hace ruido cuando aumenta: piden un asesor, comprobantes y mensajes nuevos. */
  loud: boolean;
}

export type NoticeCounts = Record<string, number>;

export const countsOf = (items: readonly Notice[]): NoticeCounts => Object.fromEntries(items.map((n) => [n.kind, n.count]));

/**
 * Los avisos con ruido que aumentaron desde la consulta anterior (D-128). En la primera consulta no
 * suena nada: lo que ya estaba no es nuevo.
 */
export function newLoudNotices(previous: NoticeCounts | null, items: readonly Notice[]): Notice[] {
  if (!previous) return [];
  return items.filter((n) => n.loud && n.count > (previous[n.kind] ?? 0));
}

/** Dos tonos cortos con el parlante de la compu, sin archivos de audio. */
export function playChime(): void {
  const Ctx = window.AudioContext;
  if (!Ctx) return;
  const ctx = new Ctx();
  [880, 1320].forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = ctx.currentTime + i * 0.18;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.25, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.3);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.32);
  });
  setTimeout(() => void ctx.close(), 1000);
}

/** Aviso del sistema operativo (si el navegador tiene permiso), para cuando el ERP está en otra pestaña. */
export function showSystemNotice(n: Notice): void {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  new Notification(`Via Vinilo · ${n.title}`, { body: n.detail, tag: n.kind });
}

/**
 * Avisos borrados (D-129), como en el iPhone: se guarda cuántos había de cada tipo al borrarlo. Vuelve a
 * aparecer solo si entra algo nuevo (la cantidad pasa de la que se borró).
 */
export type Dismissed = NoticeCounts;

export const visibleNotices = (items: readonly Notice[], dismissed: Dismissed): Notice[] => items.filter((n) => n.count > (dismissed[n.kind] ?? 0));

/** Borra un aviso (por su tipo) o todos los que se ven. */
export function dismiss(dismissed: Dismissed, items: readonly Notice[], kind?: string): Dismissed {
  const next = { ...dismissed };
  for (const n of items) if (!kind || n.kind === kind) next[n.kind] = n.count;
  return next;
}

/**
 * Si la cantidad bajó (se atendió algo), lo borrado baja con ella: así lo que entre después avisa.
 * "Borré 5 chats sin leer; atendí 3; entra uno nuevo" → avisa con 3.
 */
export function pruneDismissed(dismissed: Dismissed, items: readonly Notice[]): Dismissed {
  const counts = countsOf(items);
  const next: Dismissed = {};
  for (const [kind, n] of Object.entries(dismissed)) {
    const kept = Math.min(n, counts[kind] ?? 0);
    if (kept > 0) next[kind] = kept;
  }
  return next;
}
