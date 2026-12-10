/** Coaching-Roadmap: reine Hilfsfunktionen (Zeitachse, Fortschritt, Vorlagen). */
export const ROADMAP_KINDS = ["phase", "milestone", "goal", "training_block", "nutrition_phase", "checkin", "appointment", "task", "content"] as const;
export type RoadmapKind = (typeof ROADMAP_KINDS)[number];

export interface RoadmapEntry {
  id: string;
  kind: RoadmapKind;
  title: string;
  start: string;
  end: string | null;
  status: "planned" | "done" | "skipped";
  /** Quelle: eigener Roadmap-Eintrag oder abgeleitet aus Modul (nur Anzeige) */
  source: "roadmap" | "checkin" | "appointment" | "task" | "program" | "nutrition" | "goal";
  href?: string;
}

const DAY = 86_400_000;
const ms = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
export const addDays = (iso: string, days: number) => new Date(ms(iso) + days * DAY).toISOString().slice(0, 10);
export const diffDays = (a: string, b: string) => Math.round((ms(b) - ms(a)) / DAY);

/** Gesamtzeitraum der Roadmap (früheste Startzeit bis späteste End-/Startzeit). */
export function span(entries: Pick<RoadmapEntry, "start" | "end">[]): { from: string; to: string } | null {
  if (!entries.length) return null;
  const from = entries.map((e) => e.start).sort()[0];
  const to = entries.map((e) => e.end ?? e.start).sort().at(-1)!;
  return { from, to };
}

/**
 * Fortschritt: Zeitanteil (heute im Gesamtzeitraum) und Anteil erledigter Meilensteine/Ziele.
 * Übersprungene Einträge zählen nicht.
 */
export function progress(entries: RoadmapEntry[], today: string) {
  const s = span(entries);
  const time = !s ? null : s.to === s.from ? (today >= s.to ? 1 : 0) : Math.min(1, Math.max(0, diffDays(s.from, today) / diffDays(s.from, s.to)));
  const goals = entries.filter((e) => (e.kind === "milestone" || e.kind === "goal") && e.status !== "skipped");
  const done = goals.filter((e) => e.status === "done").length;
  return { time, milestonesDone: done, milestonesTotal: goals.length, milestoneRate: goals.length ? done / goals.length : null };
}

/** Position eines Eintrags auf einer Zeitachse in Prozent (für die visuelle Darstellung). */
export function position(entry: Pick<RoadmapEntry, "start" | "end">, range: { from: string; to: string }) {
  const total = Math.max(1, diffDays(range.from, range.to) + 1);
  const left = Math.max(0, diffDays(range.from, entry.start)) / total;
  const len = Math.max(1, diffDays(entry.start, entry.end ?? entry.start) + 1) / total;
  return { left: Math.round(left * 1000) / 10, width: Math.max(0.8, Math.min(100 - left * 100, Math.round(len * 1000) / 10)) };
}

export interface TemplateItem { kind: RoadmapKind; title: string; description?: string | null; offset_days: number; duration_days: number | null }

/** Aus konkreten Einträgen eine Vorlage mit relativen Tagen ab Start (ohne Verknüpfungen zu Inhalten). */
export function toTemplate(items: { kind: RoadmapKind; title: string; description: string | null; start_date: string; end_date: string | null }[]): TemplateItem[] {
  const s = span(items.map((i) => ({ start: i.start_date, end: i.end_date })));
  if (!s) return [];
  return items.filter((i) => i.kind !== "content").map((i) => ({
    kind: i.kind, title: i.title, description: i.description,
    offset_days: diffDays(s.from, i.start_date), duration_days: i.end_date ? diffDays(i.start_date, i.end_date) : null,
  }));
}

/** Vorlage auf ein Startdatum anwenden. */
export function fromTemplate(items: TemplateItem[], start: string) {
  return items.map((i) => {
    const s = addDays(start, i.offset_days);
    return { kind: i.kind, title: i.title, description: i.description ?? null, start_date: s, end_date: i.duration_days != null ? addDays(s, i.duration_days) : null };
  });
}
