/**
 * Dringlichkeit eines Check-ins für die Arbeitsliste des Coaches – nachvollziehbar und ohne Bewertung der Person:
 * Gesprächswunsch (+30), Rücksprache-Markierung (+20), Wartezeit seit Einreichung (+5 je Tag, max. 35)
 * bzw. Überfälligkeit offener Check-ins (+3 je Tag, max. 21). Gleichstand: ältere Fälligkeit zuerst.
 */
export interface UrgencyInput {
  status: string;
  due_date: string;
  submitted_at: string | null;
  call_requested: boolean;
  needs_followup: boolean;
}

const DAY = 86_400_000;

export function urgencyScore(c: UrgencyInput, nowMs: number, todayIso: string): number {
  let score = 0;
  if (c.call_requested) score += 30;
  if (c.needs_followup) score += 20;
  if (c.status === "submitted" && c.submitted_at) {
    score += Math.min(35, Math.max(0, Math.floor((nowMs - Date.parse(c.submitted_at)) / DAY)) * 5);
  } else if (c.status === "open" && c.due_date < todayIso) {
    score += Math.min(21, Math.floor((Date.parse(`${todayIso}T00:00:00Z`) - Date.parse(`${c.due_date}T00:00:00Z`)) / DAY) * 3);
  }
  return score;
}

export function sortByUrgency<T extends UrgencyInput>(rows: T[], nowMs: number, todayIso: string): T[] {
  return [...rows]
    .map((r) => ({ r, s: urgencyScore(r, nowMs, todayIso) }))
    .sort((a, b) => b.s - a.s || a.r.due_date.localeCompare(b.r.due_date))
    .map((x) => x.r);
}
