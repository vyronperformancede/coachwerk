/** Reine Hilfsfunktionen für „Jetzt buchen“ (Server und Tests). */

export type BillingInterval = "one_time" | "monthly" | "quarterly" | "yearly";

/** Stripe-Intervall eines Pakets; null = Einmalzahlung. */
export function stripeRecurring(billing: BillingInterval): { interval: "month" | "year"; interval_count: number } | null {
  switch (billing) {
    case "monthly": return { interval: "month", interval_count: 1 };
    case "quarterly": return { interval: "month", interval_count: 3 };
    case "yearly": return { interval: "year", interval_count: 1 };
    default: return null;
  }
}

/**
 * Zeitpunkt (Unix-Sekunden), zu dem das Stripe-Abo enden soll, oder null (läuft weiter).
 * Gekündigt → Ende des Kündigungstags; aktiv und befristet ohne automatische Verlängerung → Ende des letzten Laufzeittags.
 * Abbuchungen erfolgen im Voraus, daher endet das Abo vor dem nächsten Abrechnungszeitraum.
 */
export function subscriptionCancelAt(c: { status: string; end_date: string | null; auto_renew: boolean; cancel_effective_date: string | null }): number | null {
  const endOfDay = (d: string) => Math.floor(Date.parse(`${d}T23:59:59Z`) / 1000);
  if (c.status === "cancelled" && c.cancel_effective_date) return endOfDay(c.cancel_effective_date);
  if (c.status === "active" && c.end_date && !c.auto_renew) return endOfDay(c.end_date);
  return null;
}

/** Betrag je Zeitraum lesbar (z. B. für die Zusammenfassung vor der Zahlung). */
export const isRecurring = (billing: BillingInterval) => billing !== "one_time";
