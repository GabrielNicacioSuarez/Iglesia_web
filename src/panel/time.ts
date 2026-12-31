const tz = "America/Lima";

export const hora = (s: string) => new Date(s).toLocaleTimeString("es-PE", { timeZone: tz, hour: "2-digit", minute: "2-digit" });
export const dia = (s: string) => new Date(s).toLocaleDateString("es-PE", { timeZone: tz, weekday: "long", day: "numeric", month: "long", year: "numeric" });
export const cuando = (s: string) => `${new Date(s).toLocaleDateString("es-PE", { timeZone: tz, day: "2-digit", month: "short", year: "numeric" })} · ${hora(s)}`;

const rtf = new Intl.RelativeTimeFormat("es", { numeric: "auto" });
export function hace(s: string) {
  const sec = (new Date(s).getTime() - Date.now()) / 1000;
  if (Math.abs(sec) < 60) return "hace un momento";
  if (Math.abs(sec) < 3600) return rtf.format(Math.round(sec / 60), "minute");
  if (Math.abs(sec) < 86400) return rtf.format(Math.round(sec / 3600), "hour");
  return rtf.format(Math.round(sec / 86400), "day");
}
