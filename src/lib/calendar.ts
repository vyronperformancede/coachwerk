/** Kalender-Hilfsfunktionen (rein, ohne Server-Abhängigkeiten – getestet in calendar.test.ts). */

/** Offset der Zeitzone zum Zeitpunkt `date` in Minuten (z. B. +60 für Berlin im Winter). */
export function tzOffsetMinutes(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return Math.round((asUtc - date.getTime()) / 60000);
}

/** Lokale Wandzeit ("YYYY-MM-DDTHH:mm") in einer Zeitzone → UTC-Date. Berücksichtigt Sommerzeit. */
export function zonedToUtc(local: string, timeZone: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!m) return null;
  const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  let ts = guess - tzOffsetMinutes(new Date(guess), timeZone) * 60000;
  // zweiter Durchlauf für Zeitpunkte nahe der Umstellung
  ts = guess - tzOffsetMinutes(new Date(ts), timeZone) * 60000;
  return new Date(ts);
}

/** UTC-Zeitpunkt → lokales "YYYY-MM-DDTHH:mm" in der Zeitzone (für datetime-local-Felder). */
export function utcToZonedInput(date: Date, timeZone: string): string {
  const shifted = new Date(date.getTime() + tzOffsetMinutes(date, timeZone) * 60000);
  return shifted.toISOString().slice(0, 16);
}

/** Datum (YYYY-MM-DD) des Kalendertags von `date` in der Zeitzone. */
export function dayInTz(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(date);
}

export function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Montag der Woche, in der `iso` liegt. */
export function mondayOf(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7;
  return addDaysIso(iso, -dow);
}

export type Repeat = "none" | "weekly" | "biweekly";

/** Startzeitpunkte einer Terminserie (lokale Wandzeit bleibt über Sommerzeitwechsel gleich). */
export function expandSeries(local: string, timeZone: string, repeat: Repeat, count: number): Date[] {
  const n = repeat === "none" ? 1 : Math.max(1, Math.min(52, count));
  const step = repeat === "biweekly" ? 14 : 7;
  const [datePart, timePart] = local.split("T");
  const out: Date[] = [];
  for (let i = 0; i < n; i++) {
    const d = zonedToUtc(`${addDaysIso(datePart, i * step)}T${timePart}`, timeZone);
    if (d) out.push(d);
  }
  return out;
}

// ---------------------------------------------------------------------------
// ICS (RFC 5545)
// ---------------------------------------------------------------------------

export interface IcsEvent {
  uid: string;
  start: Date;
  end: Date;
  summary: string;
  description?: string | null;
  location?: string | null;
  url?: string | null;
  cancelled?: boolean;
  updated?: Date;
}

const icsDate = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** Text maskieren (Backslash, Semikolon, Komma, Zeilenumbrüche). */
export function icsEscape(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Zeilen > 75 Oktette falten. */
function fold(line: string): string {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const chunks: string[] = [];
  let current = "";
  let size = 0;
  for (const ch of line) {
    const len = new TextEncoder().encode(ch).length;
    if (size + len > (chunks.length ? 74 : 75)) { chunks.push(current); current = ""; size = 0; }
    current += ch;
    size += len;
  }
  chunks.push(current);
  return chunks.join("\r\n ");
}

export function buildIcs(events: IcsEvent[], prodName: string): string {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", `PRODID:-//${icsEscape(prodName)}//DE`, "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
  for (const e of events) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${e.uid}`,
      `DTSTAMP:${icsDate(e.updated ?? new Date())}`,
      `DTSTART:${icsDate(e.start)}`,
      `DTEND:${icsDate(e.end)}`,
      `SUMMARY:${icsEscape(e.summary)}`,
    );
    if (e.description) lines.push(`DESCRIPTION:${icsEscape(e.description)}`);
    if (e.location) lines.push(`LOCATION:${icsEscape(e.location)}`);
    if (e.url) lines.push(`URL:${e.url}`);
    lines.push(`STATUS:${e.cancelled ? "CANCELLED" : "CONFIRMED"}`, "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
