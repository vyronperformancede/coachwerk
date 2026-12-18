/** M15 Paketpreis-Rechner: Preis pro Kunde aus echter Betreuungszeit und Wunsch-Einkommen. Reine Rechnung, keine Steuerberatung. */
export interface PriceInput {
  /** gewünschtes Netto-Einkommen pro Monat (nach Kosten und Rücklage) in Euro */
  targetIncome: number;
  /** verfügbare Coaching-Stunden pro Woche */
  hoursPerWeek: number;
  /** Betreuungszeit pro Kunde und Woche in Minuten */
  minutesPerClient: number;
  /** feste Kosten pro Monat (Software, Versicherung, Werbung) in Euro */
  fixedCosts: number;
  /** Rücklage für Steuern und Krankenversicherung in Prozent des Gewinns */
  reservePct: number;
  /** Zahlungsgebühren in Prozent vom Umsatz */
  feePct: number;
}

export interface PriceResult {
  capacity: number;
  /** angenommene Auslastung (80 % der Kapazität, mindestens 1 Kunde) */
  plannedClients: number;
  monthlyPrice: number;
  hourlyRate: number;
  packages: { months: 1 | 3 | 6; discountPct: number; monthly: number; total: number }[];
  /** reicht die Zeit nicht für die Wunsch-Einnahme, auch bei voller Auslastung zum Höchstpreis? */
  revenueNeeded: number;
}

const WEEKS_PER_MONTH = 52 / 12;
const roundPrice = (v: number) => (v <= 0 ? 0 : Math.ceil(v / 5) * 5 - 1);

export function packagePrice(i: PriceInput): PriceResult {
  const minutes = Math.max(5, i.minutesPerClient);
  const capacity = Math.max(0, Math.floor((Math.max(0, i.hoursPerWeek) * 60) / minutes));
  const plannedClients = Math.max(1, Math.floor(capacity * 0.8));
  const reserve = Math.min(0.9, Math.max(0, i.reservePct / 100));
  const fee = Math.min(0.5, Math.max(0, i.feePct / 100));
  // Umsatz so, dass nach Gebühren, Fixkosten und Rücklage das Wunsch-Einkommen bleibt
  const profitNeeded = Math.max(0, i.targetIncome) / (1 - reserve);
  const revenueNeeded = (profitNeeded + Math.max(0, i.fixedCosts)) / (1 - fee);
  const monthlyPrice = roundPrice(revenueNeeded / plannedClients);
  const hoursPerClientMonth = (minutes / 60) * WEEKS_PER_MONTH;
  const hourlyRate = hoursPerClientMonth > 0 ? Math.round(monthlyPrice / hoursPerClientMonth) : 0;
  const packages = ([[1, 0], [3, 5], [6, 10]] as const).map(([months, discountPct]) => {
    const monthly = roundPrice(monthlyPrice * (1 - discountPct / 100));
    return { months, discountPct, monthly, total: monthly * months };
  });
  return { capacity, plannedClients, monthlyPrice, hourlyRate, packages, revenueNeeded: Math.round(revenueNeeded) };
}

/** Betreuungszeit aus echten Daten der letzten 30 Tage (Minuten pro Kunde und Woche). null = zu wenig Daten. */
export function realMinutesPerClient(d: { messages: number; checkinReviews: number; planVersions: number; appointmentMinutes: number; clients: number; days?: number }) {
  if (d.clients <= 0) return null;
  const total = d.messages * 1.5 + d.checkinReviews * 6 + d.planVersions * 25 + d.appointmentMinutes;
  if (total < 30) return null;
  const weeks = (d.days ?? 30) / 7;
  return Math.max(5, Math.round(total / d.clients / weeks));
}
