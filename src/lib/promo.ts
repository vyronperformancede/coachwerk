import type { TranslateFn } from "@/i18n/translate";
import { formatMoney } from "@/i18n/format";
import type { Locale } from "@/i18n/config";

/** Gutscheincodes (Aktionen): gemeinsame Helfer für Server und Client. */
export const PROMO_COOKIE = "cw_promo";
export const PROMO_COOKIE_MAX_AGE = 30 * 24 * 3600;
export const PROMO_CODE_RE = /^[A-Z0-9][A-Z0-9-]{2,29}$/;

export type PromoAudience = "all" | "coach" | "self";

/** Konditionen eines gültigen Codes, wie `promo_code_preview` sie liefert. */
export interface PromoPreview {
  code: string;
  audience: PromoAudience;
  percentOff: number | null;
  amountOffCents: number | null;
  currency: string;
  duration: "once" | "repeating" | "forever";
  durationMonths: number | null;
  expiresAt: string | null;
  firstTimeOnly: boolean;
}

/** Eingabe normalisieren (Großbuchstaben, ohne Leerzeichen); ungültige Werte → null. */
export function normalizePromoCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const v = raw.trim().toUpperCase();
  return PROMO_CODE_RE.test(v) ? v : null;
}

export function parsePromoPreview(raw: unknown): PromoPreview | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.code !== "string" || !["all", "coach", "self"].includes(r.audience as string)) return null;
  if (!["once", "repeating", "forever"].includes(r.duration as string)) return null;
  const num = (v: unknown) => (v == null ? null : Number(v));
  return {
    code: r.code, audience: r.audience as PromoAudience, percentOff: num(r.percentOff), amountOffCents: num(r.amountOffCents),
    currency: typeof r.currency === "string" ? r.currency : "EUR", duration: r.duration as PromoPreview["duration"],
    durationMonths: num(r.durationMonths), expiresAt: typeof r.expiresAt === "string" ? r.expiresAt : null, firstTimeOnly: r.firstTimeOnly !== false,
  };
}

/** Passt der Code zur Kundengruppe? (Coach-Tarife bzw. Nutzer-Tarife) */
export const promoFits = (p: Pick<PromoPreview, "audience">, kind: "coach" | "self") => p.audience === "all" || p.audience === kind;

/** „20 % Rabatt auf die ersten 3 Monate“ / „10,00 € Rabatt einmalig“ */
export function describePromo(p: Pick<PromoPreview, "percentOff" | "amountOffCents" | "currency" | "duration" | "durationMonths">, t: TranslateFn, locale: Locale): string {
  const value = p.percentOff != null
    ? t("promo.valuePercent", { value: new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(p.percentOff) })
    : t("promo.valueAmount", { value: formatMoney(p.amountOffCents ?? 0, locale, p.currency) });
  const duration = p.duration === "forever" ? t("promo.durationForever")
    : p.duration === "repeating" ? t("promo.durationMonths", { months: p.durationMonths ?? 1 })
    : t("promo.durationOnce");
  return t("promo.describe", { value, duration });
}
