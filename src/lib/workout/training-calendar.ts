import { addDaysIso, dayInTz, zonedToUtc } from "@/lib/calendar";

/** Feste Trainingszeiten (Wochentage 0 = Montag … 6 = Sonntag) für das Kalender-Abo. */
export interface TrainingSchedule {
  clientId: string;
  weekdays: number[];
  /** "HH:MM" in der Zeitzone der Person */
  time: string;
  minutes: number;
  timezone: string;
  updatedAt: string;
  program: string | null;
}

export interface TrainingOccurrence { uid: string; start: Date; end: Date; summary: string; updated: Date }

/** Termine ab heute für `weeks` Wochen (Standard 8), je vorgesehenem Wochentag einer. */
export function trainingOccurrences(s: TrainingSchedule, now: Date, label: string, weeks = 8): TrainingOccurrence[] {
  const out: TrainingOccurrence[] = [];
  if (!/^\d{2}:\d{2}$/.test(s.time) || !s.weekdays.length) return out;
  const today = dayInTz(now, s.timezone);
  const summary = s.program ? `${label} · ${s.program}` : label;
  for (let i = 0; i < weeks * 7; i++) {
    const day = addDaysIso(today, i);
    const wd = (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
    if (!s.weekdays.includes(wd)) continue;
    const start = zonedToUtc(`${day}T${s.time}`, s.timezone);
    if (!start) continue;
    out.push({ uid: `training-${s.clientId}-${day}`, start, end: new Date(start.getTime() + s.minutes * 60_000), summary, updated: new Date(s.updatedAt) });
  }
  return out;
}
