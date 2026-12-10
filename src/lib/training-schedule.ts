/** Datum als YYYY-MM-DD in einer Zeitzone. */
export function isoDateInTz(date: Date, timeZone = "Europe/Berlin") {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

/** Wochentag 0 = Montag … 6 = Sonntag für ein YYYY-MM-DD-Datum. */
export function weekdayIndex(iso: string) {
  const d = new Date(`${iso}T12:00:00Z`).getUTCDay();
  return (d + 6) % 7;
}

/**
 * Welche Programmwoche gilt an einem Datum? Woche 0 beginnt mit der Kalenderwoche des Startdatums.
 * Bei `repeat` läuft der Plan zyklisch weiter, sonst bleibt er nach dem Ende in der letzten Woche stehen (null = beendet).
 */
export function programWeekFor(startIso: string, dateIso: string, weekCount: number, repeat: boolean): number | null {
  if (weekCount <= 0) return null;
  const start = new Date(`${startIso}T12:00:00Z`);
  const mondayStart = new Date(start);
  mondayStart.setUTCDate(start.getUTCDate() - weekdayIndex(startIso));
  const diffDays = Math.floor((new Date(`${dateIso}T12:00:00Z`).getTime() - mondayStart.getTime()) / 86_400_000);
  if (diffDays < 0 || dateIso < startIso) return null;
  const w = Math.floor(diffDays / 7);
  if (w < weekCount) return w;
  return repeat ? w % weekCount : null;
}
