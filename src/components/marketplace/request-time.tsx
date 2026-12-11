import { intlTag, type Locale } from "@/i18n/config";
import type { TranslateFn } from "@/i18n/translate";
import { formatDate } from "@/i18n/format";

const time = (iso: string, locale: Locale, tz: string) =>
  new Intl.DateTimeFormat(intlTag(locale), { hour: "2-digit", minute: "2-digit", timeZone: tz }).format(new Date(iso));

/** „Mo., 15.12.2026, 18:00 bis 18:30 Uhr“ in der angegebenen Zeitzone. */
export function requestWhen(t: TranslateFn, locale: Locale, startsAt: string, endsAt: string, tz = "Europe/Berlin") {
  return t("marketplace.request.when", { date: formatDate(startsAt, locale, tz), from: time(startsAt, locale, tz), to: time(endsAt, locale, tz) });
}
