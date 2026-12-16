/**
 * Umsatz-Cockpit: Monatsumsatz, wiederkehrender Umsatz (MRR) und eine regelbasierte Prognose für die
 * nächsten 3 Monate aus Verträgen und offenen Einzelzahlungen. Keine KI, keine laufenden Kosten.
 *
 * Prognose je Vertrag: Abbuchungstermine ab Startdatum (nach Probezeit) im Takt der Abrechnung.
 * „Sicher“ ist ein Termin, solange der Vertrag frühestens danach enden kann (Mindestlaufzeit,
 * Kündigungsfrist, feste Laufzeit, laufende Verlängerungsperiode). Danach gilt er als „wahrscheinlich“.
 */

export type Billing = "one_time" | "monthly" | "quarterly" | "yearly";
export type ContractStatus = "draft" | "pending" | "active" | "cancelled" | "ended" | "void";
export type RiskLevel = "high" | "medium" | "low";

export type CockpitContract = {
  id: string;
  clientId: string;
  clientName: string;
  packageId: string | null;
  title: string;
  status: ContractStatus;
  billing: Billing;
  priceCents: number | null;
  currency: string;
  startDate: string;
  endDate: string | null;
  minTermEnd: string | null;
  noticeDays: number;
  trialDays: number;
  autoRenew: boolean;
  renewalMonths: number | null;
  cancelEffectiveDate: string | null;
  sentAt: string | null;
};

export type CockpitPayment = {
  clientId: string;
  clientName: string;
  contractId: string | null;
  amountCents: number;
  refundedCents: number;
  currency: string;
  status: "open" | "paid" | "failed" | "refunded" | "partially_refunded" | "void";
  /** Zahlungstag in der Zeitzone der Organisation (YYYY-MM-DD). */
  paidOn: string | null;
  dueDate: string | null;
};

export type CockpitPackage = { id: string; name: string; billing: Billing; priceCents: number | null; currency: string };
export type CockpitClient = { id: string; name: string; status: string; risk: RiskLevel | null; since: string };

export type CockpitInput = {
  today: string;
  contracts: CockpitContract[];
  payments: CockpitPayment[];
  packages: CockpitPackage[];
  clients: CockpitClient[];
};

export type MonthPoint = { month: string; paidCents: number; securedCents: number; likelyCents: number; atRiskCents: number };

export type HintKind = "expiring" | "cancelled" | "atRisk" | "upgrade" | "pending" | "noContract" | "overdue";
export type CockpitHint = {
  kind: HintKind;
  clientId?: string;
  clientName?: string;
  contractId?: string;
  /** Betroffener Umsatz pro Monat (bzw. offener Betrag bei „overdue“). */
  valueCents: number;
  date?: string;
  count?: number;
  packageId?: string;
  packageName?: string;
};

export type Cockpit = {
  currency: string;
  today: string;
  month: string;
  /** Bereits bezahlt im laufenden Monat (abzüglich Erstattungen). */
  paidThisMonthCents: number;
  /** Bis Monatsende noch erwartet (Vertragstermine + fällige Einzelzahlungen). */
  expectedRestCents: number;
  paidLastMonthCents: number;
  /** Wiederkehrender Monatsumsatz aus laufenden Verträgen (Quartal/Jahr anteilig). */
  mrrCents: number;
  recurringClients: number;
  /** Letzte 12 Monate (inkl. laufendem) mit Ist-Werten, danach 3 Prognosemonate. */
  history: MonthPoint[];
  forecast: MonthPoint[];
  forecastTotalCents: number;
  forecastSecuredCents: number;
  overdueCents: number;
  hints: CockpitHint[];
};

export const FORECAST_MONTHS = 3;
export const HISTORY_MONTHS = 12;
/** Verträge, die in so vielen Tagen enden, erscheinen als Verlängerungs-Hinweis. */
export const EXPIRING_DAYS = 60;
/** Upgrade-Vorschläge erst nach so vielen Tagen Laufzeit. */
export const UPGRADE_MIN_DAYS = 60;
/** Ausstehende Vertragsangebote nach so vielen Tagen erinnern. */
export const PENDING_REMIND_DAYS = 3;

const DAY = 86_400_000;
const PER_MONTH: Record<Billing, number> = { one_time: 0, monthly: 1, quarterly: 1 / 3, yearly: 1 / 12 };
const STEP: Record<Billing, number> = { one_time: 0, monthly: 1, quarterly: 3, yearly: 12 };

export const ym = (iso: string) => iso.slice(0, 7);
export function addMonthsYm(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}
/** Datum + n Monate; Monatsende wird gekappt (31.01. + 1 = 28./29.02.). */
export function addMonthsIso(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(d, last));
  return first.toISOString().slice(0, 10);
}
export function addDays(iso: string, n: number): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
}
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);
const maxIso = (...xs: (string | null | undefined)[]) => xs.filter((x): x is string => Boolean(x)).sort().at(-1) ?? null;

/** Monatlicher Gegenwert eines Vertrags (Einmalzahlung = 0). */
export function monthlyValue(c: Pick<CockpitContract, "billing" | "priceCents">): number {
  return Math.round((c.priceCents ?? 0) * PER_MONTH[c.billing]);
}

/** Tag, ab dem der Vertrag nicht mehr läuft (exklusiv), oder null für „läuft weiter“. */
export function effectiveEnd(c: CockpitContract): string | null {
  if (c.cancelEffectiveDate) return c.cancelEffectiveDate;
  if (c.endDate && !c.autoRenew) return c.endDate;
  return null;
}

/** Bis zu welchem Tag (exklusiv) der Umsatz vertraglich sicher ist. */
export function committedUntil(c: CockpitContract, today: string): string {
  const end = effectiveEnd(c);
  if (end) return end;
  const earliestNotice = addDays(today, c.noticeDays);
  let termEnd = c.endDate;
  if (termEnd && c.autoRenew && c.renewalMonths) {
    // Verlängerung greift, wenn die Kündigungsfrist vor Ablauf der Periode nicht mehr erreichbar ist
    for (let i = 0; termEnd < earliestNotice && i < 600; i++) termEnd = addMonthsIso(termEnd, c.renewalMonths);
  }
  return maxIso(termEnd, c.minTermEnd, earliestNotice) ?? earliestNotice;
}

/** Abbuchungstermine eines Vertrags im Zeitraum [from, to). */
export function chargeDates(c: CockpitContract, from: string, to: string): string[] {
  if (!c.priceCents || c.priceCents <= 0) return [];
  const anchor = c.trialDays > 0 ? addDays(c.startDate, c.trialDays) : c.startDate;
  const end = effectiveEnd(c);
  const stop = end && end < to ? end : to;
  if (c.billing === "one_time") return anchor >= from && anchor < stop ? [anchor] : [];
  const step = STEP[c.billing];
  // Ersten Termin ≥ from direkt anspringen (lange Laufzeiten)
  let k = Math.max(0, Math.floor(((Number(from.slice(0, 4)) - Number(anchor.slice(0, 4))) * 12 + Number(from.slice(5, 7)) - Number(anchor.slice(5, 7))) / step) - 1);
  const out: string[] = [];
  for (let guard = 0; guard < 400; guard++, k++) {
    const d = addMonthsIso(anchor, k * step);
    if (d >= stop) break;
    if (d >= from) out.push(d);
  }
  return out;
}

const isRunning = (c: CockpitContract, day: string) => {
  const end = effectiveEnd(c);
  return c.startDate <= day && (!end || end > day);
};

export function buildCockpit(input: CockpitInput): Cockpit {
  const { today } = input;
  const month = ym(today);
  // Hauptwährung: die häufigste; andere Währungen fließen nicht in Summen ein
  const counts = new Map<string, number>();
  for (const x of [...input.contracts, ...input.payments]) counts.set(x.currency, (counts.get(x.currency) ?? 0) + 1);
  const currency = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "EUR";
  const contracts = input.contracts.filter((c) => c.currency === currency);
  const payments = input.payments.filter((p) => p.currency === currency);
  const packages = input.packages.filter((p) => p.currency === currency);
  const riskOf = new Map(input.clients.map((c) => [c.id, c.risk]));

  // Ist-Umsatz je Monat
  const paidBy = new Map<string, number>();
  for (const p of payments) {
    if (!p.paidOn || !["paid", "partially_refunded", "refunded"].includes(p.status)) continue;
    paidBy.set(ym(p.paidOn), (paidBy.get(ym(p.paidOn)) ?? 0) + p.amountCents - p.refundedCents);
  }

  const live = contracts.filter((c) => c.status === "active" || c.status === "cancelled");
  const tomorrow = addDays(today, 1);
  const nextMonth = addMonthsYm(month, 1);
  const forecastEnd = `${addMonthsYm(month, FORECAST_MONTHS + 1)}-01`;

  // Prognose: laufender Rest-Monat + 3 volle Monate
  const slots = new Map<string, MonthPoint>();
  for (let i = 0; i <= FORECAST_MONTHS; i++) {
    const m = addMonthsYm(month, i);
    slots.set(m, { month: m, paidCents: i === 0 ? paidBy.get(month) ?? 0 : 0, securedCents: 0, likelyCents: 0, atRiskCents: 0 });
  }
  for (const c of live) {
    const committed = committedUntil(c, today);
    for (const d of chargeDates(c, tomorrow, forecastEnd)) {
      const slot = slots.get(ym(d));
      if (!slot) continue;
      const amount = c.priceCents ?? 0;
      if (d < committed) slot.securedCents += amount;
      else {
        slot.likelyCents += amount;
        if (riskOf.get(c.clientId) === "high") slot.atRiskCents += amount;
      }
    }
  }
  // Offene Einzelzahlungen ohne Vertrag nach Fälligkeit (überfällige zählen separat als Forderung)
  let overdueCents = 0;
  for (const p of payments) {
    if (p.status !== "open" && p.status !== "failed") continue;
    if (p.dueDate && p.dueDate < today) { overdueCents += p.amountCents; continue; }
    if (p.contractId) continue;
    const slot = slots.get(ym(p.dueDate ?? today));
    if (slot) slot.securedCents += p.amountCents;
  }

  const current = slots.get(month)!;
  const forecast = [...slots.values()].filter((s) => s.month >= nextMonth);
  const history: MonthPoint[] = [];
  for (let i = HISTORY_MONTHS - 1; i >= 0; i--) {
    const m = addMonthsYm(month, -i);
    history.push(m === month ? current : { month: m, paidCents: paidBy.get(m) ?? 0, securedCents: 0, likelyCents: 0, atRiskCents: 0 });
  }

  // Wiederkehrender Umsatz heute
  const running = live.filter((c) => isRunning(c, today) && c.billing !== "one_time");
  const mrrCents = running.reduce((s, c) => s + monthlyValue(c), 0);
  const recurringClients = new Set(running.map((c) => c.clientId)).size;

  // Hinweise
  const hints: CockpitHint[] = [];
  const horizon = addDays(today, EXPIRING_DAYS);
  const hasFollowUp = (c: CockpitContract) =>
    contracts.some((o) => o.id !== c.id && o.clientId === c.clientId && ["active", "pending"].includes(o.status) && (effectiveEnd(o) ?? "9999") > (effectiveEnd(c) ?? "9999"));
  for (const c of live) {
    const end = effectiveEnd(c);
    if (!end || end < today || end > horizon || hasFollowUp(c)) continue;
    const value = c.billing === "one_time" ? c.priceCents ?? 0 : monthlyValue(c);
    hints.push({ kind: c.cancelEffectiveDate ? "cancelled" : "expiring", clientId: c.clientId, clientName: c.clientName, contractId: c.id, valueCents: value, date: end, packageId: c.packageId ?? undefined });
  }
  for (const c of running) {
    if (riskOf.get(c.clientId) !== "high" || effectiveEnd(c)) continue;
    hints.push({ kind: "atRisk", clientId: c.clientId, clientName: c.clientName, contractId: c.id, valueCents: monthlyValue(c) });
  }
  // Upgrade: engagierte Kunden (kein Risiko) seit ≥ 60 Tagen auf einem günstigeren wiederkehrenden Paket
  const offers = packages.filter((p) => p.billing !== "one_time" && (p.priceCents ?? 0) > 0)
    .map((p) => ({ ...p, monthly: monthlyValue(p) })).sort((a, b) => a.monthly - b.monthly);
  const seenUpgrade = new Set<string>();
  for (const c of running) {
    if (seenUpgrade.has(c.clientId) || effectiveEnd(c) || riskOf.get(c.clientId) !== "low") continue;
    if (daysBetween(c.startDate, today) < UPGRADE_MIN_DAYS) continue;
    const now = monthlyValue(c);
    const next = offers.find((p) => p.monthly > now && p.id !== c.packageId);
    if (!next) continue;
    seenUpgrade.add(c.clientId);
    hints.push({ kind: "upgrade", clientId: c.clientId, clientName: c.clientName, contractId: c.id, valueCents: next.monthly - now, packageId: next.id, packageName: next.name });
  }
  for (const c of contracts) {
    if (c.status !== "pending" || !c.sentAt || daysBetween(c.sentAt.slice(0, 10), today) < PENDING_REMIND_DAYS) continue;
    hints.push({ kind: "pending", clientId: c.clientId, clientName: c.clientName, contractId: c.id, valueCents: c.billing === "one_time" ? c.priceCents ?? 0 : monthlyValue(c), date: c.sentAt.slice(0, 10) });
  }
  const withContract = new Set(input.contracts.filter((c) => ["active", "pending"].includes(c.status) || (c.status === "cancelled" && (effectiveEnd(c) ?? "") > today)).map((c) => c.clientId));
  for (const cl of input.clients) {
    if (cl.status !== "active" || withContract.has(cl.id)) continue;
    hints.push({ kind: "noContract", clientId: cl.id, clientName: cl.name, valueCents: 0, date: cl.since });
  }
  const overdueCount = payments.filter((p) => (p.status === "open" || p.status === "failed") && p.dueDate && p.dueDate < today).length;
  if (overdueCount) hints.push({ kind: "overdue", valueCents: overdueCents, count: overdueCount });

  const forecastTotalCents = forecast.reduce((s, m) => s + m.securedCents + m.likelyCents, 0);
  const forecastSecuredCents = forecast.reduce((s, m) => s + m.securedCents, 0);
  return {
    currency, today, month,
    paidThisMonthCents: current.paidCents,
    expectedRestCents: current.securedCents + current.likelyCents,
    paidLastMonthCents: paidBy.get(addMonthsYm(month, -1)) ?? 0,
    mrrCents, recurringClients,
    history, forecast, forecastTotalCents, forecastSecuredCents, overdueCents,
    hints: hints.sort((a, b) => HINT_ORDER.indexOf(a.kind) - HINT_ORDER.indexOf(b.kind) || b.valueCents - a.valueCents || (a.clientName ?? "").localeCompare(b.clientName ?? "")),
  };
}

export const HINT_ORDER: HintKind[] = ["overdue", "cancelled", "expiring", "atRisk", "pending", "upgrade", "noContract"];
