/** How the country of the user writes dates and numbers in a language: "fr-CA", or "fr" if unknown. */
export const region = (language: string) =>
  (globalThis.navigator?.languages ?? []).find((name) => name.split("-")[0] === language) ?? language;

const UNITS = [
  ["minute", 60_000],
  ["hour", 3_600_000],
  ["day", 86_400_000],
] as const;

/** "2 hours ago", "yesterday", then the date. */
export function ago(locale: string, at: number, now = Date.now()): string {
  // Days are those of the calendar: last evening is yesterday.
  const day = (time: number) => new Date(time).setHours(0, 0, 0, 0);
  const days = Math.round((day(now) - day(at)) / UNITS[2][1]);
  if (days > 6) {
    const year = new Date(at).getFullYear() === new Date(now).getFullYear() ? undefined : "numeric";
    return new Date(at).toLocaleDateString(locale, { day: "numeric", month: "long", year });
  }
  const said = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  if (days > 0) return said.format(-days, "day");
  const [unit, size] = now - at >= UNITS[1][1] ? UNITS[1] : UNITS[0];
  return said.format(-Math.max(0, Math.floor((now - at) / size)), unit);
}
