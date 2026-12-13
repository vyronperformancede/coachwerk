import "server-only";
import { buildContractText } from "@/server/contracts";
import { termEnd } from "@/lib/contracts";
import type { TranslateFn } from "@/i18n/translate";
import type { Locale } from "@/i18n/config";
import type { BookablePackage } from "@/server/package-booking";

/**
 * Vertragstext einer Online-Buchung – dieselbe Logik wie beim Versand eines Vertrags durch das Team
 * (Vorlage des Pakets oder Standardtext). Vorschau und gespeicherter Text verwenden diese Funktion.
 */
export function bookingContractText(pkg: BookablePackage, client: { first: string; full: string }, today: string, t: TranslateFn, locale: Locale): string {
  const p = pkg.package;
  const autoRenew = p.auto_renew && p.renewal_months != null && p.duration_months != null;
  return buildContractText(pkg.package.template_body, {
    title: p.name, billing: p.billing, price_cents: p.price_cents, currency: p.currency, start_date: today,
    end_date: termEnd(today, p.duration_months), min_term_end: p.min_term_months > 0 ? termEnd(today, p.min_term_months) : null,
    notice_days: p.notice_days, trial_days: 0, auto_renew: autoRenew, renewal_months: autoRenew ? p.renewal_months : null,
    services: p.services, individual_terms: null,
  }, {
    client: client.full, clientFirst: client.first, coach: pkg.legal_name || pkg.org_name, packageName: p.name, today,
    org: { name: pkg.org_name, legal_name: pkg.legal_name, address_line1: pkg.address_line1, postal_code: pkg.postal_code, city: pkg.city, country: pkg.country, currency: p.currency, locale: pkg.locale ?? locale },
  }, t, locale);
}
