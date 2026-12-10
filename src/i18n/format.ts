import type { Locale } from "./config";

const tag = (l: Locale) => (l === "de" ? "de-DE" : "en-GB");

export const formatDate = (d: Date | string, locale: Locale, tz = "Europe/Berlin") =>
  new Intl.DateTimeFormat(tag(locale), { dateStyle: "medium", timeZone: tz }).format(new Date(d));

export const formatDateTime = (d: Date | string, locale: Locale, tz = "Europe/Berlin") =>
  new Intl.DateTimeFormat(tag(locale), { dateStyle: "medium", timeStyle: "short", timeZone: tz }).format(new Date(d));

export const formatNumber = (n: number, locale: Locale, digits = 0) =>
  new Intl.NumberFormat(tag(locale), { maximumFractionDigits: digits, minimumFractionDigits: 0 }).format(n);

/** Beträge werden immer in kleinster Währungseinheit (Cent) gespeichert. */
export const formatMoney = (cents: number, locale: Locale, currency = "EUR") =>
  new Intl.NumberFormat(tag(locale), { style: "currency", currency }).format(cents / 100);

export const KG_PER_LB = 0.45359237;
export const CM_PER_IN = 2.54;
export const KM_PER_MI = 1.609344;
export const kgToLb = (kg: number) => kg / KG_PER_LB;
export const lbToKg = (lb: number) => lb * KG_PER_LB;
export const cmToIn = (cm: number) => cm / CM_PER_IN;
export const kmToMi = (km: number) => km / KM_PER_MI;
