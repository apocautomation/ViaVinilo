/** Fecha de hoy en Salta, como día/mes/año ("01/12/2026"), corrida `plusDays` días. */
function saltaDate(now: Date, plusDays: number): { text: string; weekday: string } {
  const day = new Date(now.getTime() + plusDays * 864e5);
  const parts = new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Salta", day: "2-digit", month: "2-digit", year: "numeric", weekday: "long" }).formatToParts(day);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return { text: `${get("day")}/${get("month")}/${get("year")}`, weekday: get("weekday") };
}

/**
 * Días para "Listo para retirar" (D-125): casi todo se entrega hoy o mañana. Si mañana es domingo, el
 * siguiente es el lunes. Para otra fecha queda el campo de siempre.
 */
export function pickupDays(now: Date): { label: string; date: string }[] {
  const today = saltaDate(now, 0);
  const tomorrow = saltaDate(now, 1);
  const next = tomorrow.weekday === "domingo" ? { label: "Lunes", date: saltaDate(now, 2).text } : { label: "Mañana", date: tomorrow.text };
  return [{ label: "Hoy", date: today.text }, next];
}
