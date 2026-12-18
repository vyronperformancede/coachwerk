/* -------------------------------------------------------------------------
 * Coach-Einblicke ohne KI: Kapazitäts-Planer (N19), Plan-Wirksamkeit (N16),
 * Klienten-Zwillinge (N15). Reine Rechenfunktionen.
 * ----------------------------------------------------------------------- */

// ---------- N19 ----------
export interface CapacityInput {
  activeClients: number;
  /** Check-ins pro Woche (Schnitt der letzten 4 Wochen) */
  checkinsPerWeek: number;
  /** Eingehende Nachrichten von Kunden pro Woche (Schnitt der letzten 4 Wochen) */
  messagesPerWeek: number;
  minutesPerCheckin: number;
  minutesPerMessage: number;
  /** Zusätzliche feste Zeit je Kunde und Woche (Pläne anpassen usw.) */
  minutesPerClient: number;
  hoursAvailable: number;
}
export interface CapacityResult { hoursUsed: number; loadPct: number; perClientMin: number; freeClients: number; level: "ok" | "high" | "over" }

export function capacity(i: CapacityInput): CapacityResult {
  const minutes = i.checkinsPerWeek * i.minutesPerCheckin + i.messagesPerWeek * i.minutesPerMessage + i.activeClients * i.minutesPerClient;
  const hoursUsed = Math.round((minutes / 60) * 10) / 10;
  const loadPct = i.hoursAvailable > 0 ? Math.round((minutes / 60 / i.hoursAvailable) * 100) : 0;
  // Zeit je Kunde: aus den echten Werten, sonst aus den Annahmen für einen typischen Kunden (1 Check-in, 5 Nachrichten)
  const perClientMin = i.activeClients > 0 ? minutes / i.activeClients : i.minutesPerCheckin + 5 * i.minutesPerMessage + i.minutesPerClient;
  const freeMin = i.hoursAvailable * 60 * 0.9 - minutes; // 10 % Puffer
  const freeClients = perClientMin > 0 ? Math.max(0, Math.floor(freeMin / perClientMin)) : 0;
  return { hoursUsed, loadPct, perClientMin: Math.round(perClientMin), freeClients, level: loadPct > 100 ? "over" : loadPct >= 85 ? "high" : "ok" };
}

// ---------- N16 ----------
export interface AssignmentOutcome {
  templateId: string;
  /** Gewichtsveränderung je 4 Wochen in der Laufzeit (null = zu wenig Wiegungen) */
  kgPer4w: number | null;
  /** Abgegebene / fällige Check-ins in der Laufzeit (null = keine fällig) */
  checkinRate: number | null;
  workoutsPerWeek: number;
}
export interface TemplateEffect { templateId: string; clients: number; kgPer4w: number | null; checkinRate: number | null; workoutsPerWeek: number }

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const r = (n: number | null, d: number) => (n == null ? null : Math.round(n * 10 ** d) / 10 ** d);

export function templateEffects(rows: AssignmentOutcome[]): TemplateEffect[] {
  const by = new Map<string, AssignmentOutcome[]>();
  for (const row of rows) by.set(row.templateId, [...(by.get(row.templateId) ?? []), row]);
  return [...by.entries()].map(([templateId, list]) => ({
    templateId, clients: list.length,
    kgPer4w: r(mean(list.map((x) => x.kgPer4w).filter((x): x is number => x != null)), 1),
    checkinRate: r(mean(list.map((x) => x.checkinRate).filter((x): x is number => x != null)), 2),
    workoutsPerWeek: r(mean(list.map((x) => x.workoutsPerWeek)), 1) ?? 0,
  })).sort((a, b) => b.clients - a.clients || (b.checkinRate ?? 0) - (a.checkinRate ?? 0));
}

/** Steigung in kg je 4 Wochen aus Wiegungen (lineare Regression), mind. 2 Wiegungen über mind. 14 Tage. */
export function kgPer4Weeks(points: { date: string; kg: number }[]): number | null {
  if (points.length < 2) return null;
  const xs = points.map((p) => Date.parse(`${p.date}T12:00:00Z`) / 86_400_000);
  if (Math.max(...xs) - Math.min(...xs) < 14) return null;
  const mx = mean(xs)!, my = mean(points.map((p) => p.kg))!;
  let num = 0, den = 0;
  points.forEach((p, k) => { num += (xs[k] - mx) * (p.kg - my); den += (xs[k] - mx) ** 2; });
  return den ? Math.round((num / den) * 28 * 10) / 10 : null;
}

// ---------- N15 ----------
export interface TwinProfile { id: string; goal: string | null; experience: string | null; age: number | null; startKg: number | null }

/** Ähnlichkeit 0–100 aus Ziel, Erfahrung, Alter und Startgewicht (nur vorhandene Merkmale zählen). */
export function similarity(a: TwinProfile, b: TwinProfile): number {
  let score = 0, max = 0;
  const norm = (s: string | null) => (s ?? "").trim().toLowerCase();
  if (norm(a.goal) && norm(b.goal)) {
    max += 40;
    const wa = new Set(norm(a.goal).split(/[^\p{L}\d]+/u).filter((w) => w.length > 3));
    const wb = norm(b.goal).split(/[^\p{L}\d]+/u).filter((w) => w.length > 3);
    if (norm(a.goal) === norm(b.goal) || wb.some((w) => wa.has(w))) score += 40;
  }
  if (a.experience && b.experience) { max += 15; if (a.experience === b.experience) score += 15; }
  if (a.age != null && b.age != null) { max += 20; score += 20 * Math.max(0, 1 - Math.abs(a.age - b.age) / 15); }
  if (a.startKg != null && b.startKg != null) { max += 25; score += 25 * Math.max(0, 1 - Math.abs(a.startKg - b.startKg) / 20); }
  return max >= 40 ? Math.round((score / max) * 100) : 0;
}

export function findTwins(me: TwinProfile, others: TwinProfile[], limit = 3, min = 60): { id: string; score: number }[] {
  return others.filter((o) => o.id !== me.id).map((o) => ({ id: o.id, score: similarity(me, o) }))
    .filter((x) => x.score >= min).sort((a, b) => b.score - a.score).slice(0, limit);
}
