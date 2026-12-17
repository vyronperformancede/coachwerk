/**
 * Admin-Auswertungen des Plattformbetreibers: Umsatzprognose, Kleinunternehmer-Grenze, Kosten je Kunde,
 * Quellen im Kunden-Trichter und Wochenbericht. Reine Funktionen ohne Netzwerkzugriff.
 */

/** Geschätzte Kosten je KI-Aufruf in Cent (Claude Sonnet, Stand Dezember 2026; Dollarbeträge grob in Euro umgerechnet). */
export const AI_COST_CENTS: Readonly<Record<string, number>> = {
  summarize_checkins: 1,
  message_draft: 1,
  lab_import: 3,
  plan_draft: 9,
  voice_checkin: 2,
  menu_scan: 3,
  fridge_recipe: 3,
};
export const AI_COST_DEFAULT_CENTS = 2;

export function aiCostCents(calls: Record<string, number> | null | undefined): number {
  if (!calls) return 0;
  return Object.entries(calls).reduce((sum, [feature, n]) => sum + (AI_COST_CENTS[feature] ?? AI_COST_DEFAULT_CENTS) * Math.max(0, Number(n) || 0), 0);
}

/** Stripe-Gebühr für eine Monatszahlung (europäische Karte: 1,5 % + 0,25 €), gerundet auf Cent. */
export function stripeFeeCents(amountCents: number | null | undefined): number {
  if (!amountCents || amountCents <= 0) return 0;
  return Math.round(amountCents * 0.015 + 25);
}

export interface OrgCostInput { mrrCents: number | null; calls: Record<string, number> | null; days: number }
export interface OrgCost { revenueCents: number; aiCents: number; feeCents: number; marginCents: number; negative: boolean }

/** Monatliche Marge einer Organisation: Abo-Betrag minus Stripe-Gebühr minus KI-Kosten (auf 30 Tage hochgerechnet). */
export function orgMonthlyCost({ mrrCents, calls, days }: OrgCostInput): OrgCost {
  const revenueCents = mrrCents ?? 0;
  const aiCents = Math.round(aiCostCents(calls) * (30 / Math.max(1, days)));
  const feeCents = stripeFeeCents(revenueCents);
  const marginCents = revenueCents - feeCents - aiCents;
  return { revenueCents, aiCents, feeCents, marginCents, negative: marginCents < 0 };
}

// ---------------------------------------------------------------------------
// Prognose
// ---------------------------------------------------------------------------
export interface ForecastInput {
  months: number;
  startCoaches: number;
  startSelf: number;
  coachArpuCents: number;
  selfArpuCents: number;
  /** Neue zahlende Coaches im ersten Prognosemonat und Zuwachs je weiterem Monat */
  newCoaches: number;
  newCoachesGrowth: number;
  newSelf: number;
  newSelfGrowth: number;
  /** Kündigungsquote je Monat in Prozent */
  churnCoachPct: number;
  churnSelfPct: number;
}
export interface ForecastMonth { month: string; coaches: number; self: number; mrrCents: number; cumulativeCents: number }

/** Nächster Monat im Format JJJJ-MM. */
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));

/** Monatliche Fortschreibung: Bestand × (1 − Kündigungsquote) + Neukunden; Umsatz = Bestand × Ø-Abo-Betrag. */
export function forecast(input: ForecastInput, firstMonth: string): ForecastMonth[] {
  const months = clamp(Math.round(input.months), 1, 36);
  const cc = clamp(input.churnCoachPct, 0, 100) / 100;
  const cs = clamp(input.churnSelfPct, 0, 100) / 100;
  let coaches = Math.max(0, input.startCoaches);
  let self = Math.max(0, input.startSelf);
  let cum = 0;
  const out: ForecastMonth[] = [];
  for (let i = 0; i < months; i++) {
    coaches = coaches * (1 - cc) + Math.max(0, input.newCoaches + input.newCoachesGrowth * i);
    self = self * (1 - cs) + Math.max(0, input.newSelf + input.newSelfGrowth * i);
    const mrrCents = Math.round(coaches * Math.max(0, input.coachArpuCents) + self * Math.max(0, input.selfArpuCents));
    cum += mrrCents;
    out.push({ month: addMonths(firstMonth, i), coaches: Math.round(coaches), self: Math.round(self), mrrCents, cumulativeCents: cum });
  }
  return out;
}

/** Durchschnitt der letzten Monate als Startwert für Regler (gerundet auf eine Nachkommastelle). */
export function averageOf(values: number[]): number {
  if (!values.length) return 0;
  return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10;
}

/** Kündigungsquote in Prozent aus Kündigungen je Monat und aktuellem Bestand; ohne Bestand der Standardwert. */
export function churnPct(churnPerMonth: number[], current: number, fallback: number): number {
  if (current <= 0 || !churnPerMonth.length) return fallback;
  return Math.min(50, Math.round((averageOf(churnPerMonth) / current) * 1000) / 10);
}

// ---------------------------------------------------------------------------
// Kleinunternehmer-Grenze (§ 19 UStG, Fassung ab 2025)
// ---------------------------------------------------------------------------
export const SMALL_BUSINESS_PRIOR_YEAR_LIMIT_CENTS = 2_500_000;
export const SMALL_BUSINESS_CURRENT_YEAR_LIMIT_CENTS = 10_000_000;
export const SMALL_BUSINESS_DEFAULT_WARN_PERCENT = 80;

export interface SmallBusinessSettings { priorYearTotalCents?: number | null; otherRevenueThisYearCents?: number | null; warnPercent?: number | null }
export type Level = "ok" | "warn" | "over";
export interface SmallBusinessStatus {
  totalThisYearCents: number;
  projectedYearCents: number;
  /** Anteil an 25.000 € (entscheidet über das nächste Jahr) */
  pctOfPriorLimit: number;
  /** Anteil an 100.000 € (laufendes Jahr, sofortige Wirkung) */
  pctOfCurrentLimit: number;
  nextYear: Level;
  projectedNextYear: Level;
  currentYear: Level;
  /** Vorjahr über 25.000 €: in diesem Jahr ohnehin kein Kleinunternehmer */
  priorYearOver: boolean | null;
  warnPercent: number;
}

const level = (value: number, limit: number, warnPercent: number): Level =>
  value > limit ? "over" : value >= (limit * warnPercent) / 100 ? "warn" : "ok";

/**
 * @param paidThisYearCents bezahlte Plattform-Rechnungen im laufenden Jahr
 * @param mrrCents aktueller wiederkehrender Monatsumsatz für die Hochrechnung bis Jahresende
 * @param today Datum für die verbleibenden Monate (deutsche Zeit genügt monatsgenau)
 */
export function smallBusinessStatus(paidThisYearCents: number, mrrCents: number, settings: SmallBusinessSettings, today: Date): SmallBusinessStatus {
  const warnPercent = clamp(settings.warnPercent ?? SMALL_BUSINESS_DEFAULT_WARN_PERCENT, 10, 100);
  const total = Math.max(0, paidThisYearCents) + Math.max(0, settings.otherRevenueThisYearCents ?? 0);
  const daysInYear = isLeap(today.getUTCFullYear()) ? 366 : 365;
  const dayOfYear = Math.floor((Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()) - Date.UTC(today.getUTCFullYear(), 0, 1)) / 86_400_000) + 1;
  const remainingMonths = Math.max(0, ((daysInYear - dayOfYear) / daysInYear) * 12);
  const projected = Math.round(total + Math.max(0, mrrCents) * remainingMonths);
  const prior = settings.priorYearTotalCents;
  return {
    totalThisYearCents: total,
    projectedYearCents: projected,
    pctOfPriorLimit: Math.round((total / SMALL_BUSINESS_PRIOR_YEAR_LIMIT_CENTS) * 1000) / 10,
    pctOfCurrentLimit: Math.round((total / SMALL_BUSINESS_CURRENT_YEAR_LIMIT_CENTS) * 1000) / 10,
    nextYear: level(total, SMALL_BUSINESS_PRIOR_YEAR_LIMIT_CENTS, warnPercent),
    projectedNextYear: level(projected, SMALL_BUSINESS_PRIOR_YEAR_LIMIT_CENTS, warnPercent),
    currentYear: level(total, SMALL_BUSINESS_CURRENT_YEAR_LIMIT_CENTS, warnPercent),
    priorYearOver: prior == null ? null : prior > SMALL_BUSINESS_PRIOR_YEAR_LIMIT_CENTS,
    warnPercent,
  };
}

function isLeap(y: number) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }

/** Schlechteste Stufe des Wächters (für Hinweise auf der Startseite und im Wochenbericht). */
export function smallBusinessAlert(s: SmallBusinessStatus): Level {
  if (s.priorYearOver || s.currentYear === "over" || s.nextYear === "over") return "over";
  if (s.currentYear === "warn" || s.nextYear === "warn" || s.projectedNextYear === "over") return "warn";
  return "ok";
}

// ---------------------------------------------------------------------------
// Quellen im Kunden-Trichter und Registrierung
// ---------------------------------------------------------------------------
export const SIGNUP_SOURCES = ["instagram", "tiktok", "facebook", "youtube", "google", "article", "friend", "coach", "other"] as const;
export type SignupSource = (typeof SIGNUP_SOURCES)[number];
export function isSignupSource(v: unknown): v is SignupSource { return typeof v === "string" && (SIGNUP_SOURCES as readonly string[]).includes(v); }

/** UTM-Wert wie in der Datenbank bereinigt (klein, nur a-z 0-9 . _ -), sonst null. */
export function cleanUtm(v: unknown, max = 40): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim().toLowerCase().replace(/[^a-z0-9._-]/g, "").slice(0, max);
  return s.length ? s : null;
}

export type FunnelSource = { kind: "known"; key: "referral" | "promo" | "unknown" | SignupSource } | { kind: "utm"; value: string };
export function parseFunnelSource(source: string): FunnelSource {
  if (source.startsWith("utm:")) return { kind: "utm", value: source.slice(4) };
  if (source === "referral" || source === "promo" || isSignupSource(source)) return { kind: "known", key: source };
  return { kind: "known", key: "unknown" };
}

export const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0);

// ---------------------------------------------------------------------------
// Wochenbericht
// ---------------------------------------------------------------------------
export interface WeeklySnapshot {
  mrrCents: number; payingCoaches: number; payingSelf: number; newCoaches7: number; newSelf7: number; newPaying7: number;
  canceled7: number; trialsEnding7: number; paymentProblems: number; paid7Cents: number; paidThisYearCents: number;
  smallBusiness: SmallBusinessSettings; errors7: number; openTickets: number;
}

/** Montag 7 Uhr (deutsche Zeit) oder später am Montag: fällig, falls diese Woche noch nicht versendet. */
export function weeklyReportDue(now: Date, lastSent: string | null | undefined): string | null {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23", weekday: "short" })
    .formatToParts(now).reduce<Record<string, string>>((a, p) => { a[p.type] = p.value; return a; }, {});
  if (parts.weekday !== "Mon" || Number(parts.hour) < 7) return null;
  const today = `${parts.year}-${parts.month}-${parts.day}`;
  return lastSent === today ? null : today;
}
