import "server-only";
import { createServiceClient } from "@/lib/supabase/server";
import { createTranslator } from "@/i18n/translate";
import { messagesFor } from "@/i18n/dictionaries";
import { intlTag, locales, type Locale } from "@/i18n/config";
import { publicEnv } from "@/lib/env";
import { brand } from "@/config/brand";
import { CHANGELOG, type Release } from "@/content/changelog";
import { newsletterMonth, newsletterTitles, NEWSLETTER_FIRST_MONTH } from "@/lib/newsletter";

const site = () => publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");

export const unsubscribePageUrl = (token: string) => `${site()}/newsletter/abmelden?t=${token}`;
export const unsubscribeApiUrl = (token: string) => `${site()}/api/newsletter/abmelden?t=${token}`;

/** Welche Neuerungen gerade öffentlich beworben werden (gleiche Regeln wie /neuerungen). */
async function releaseFilter() {
  const db = createServiceClient();
  const [cycle, chat, voice] = await Promise.all([
    db.rpc("cycle_module_enabled"), db.rpc("chat_reply_advertised"), db.rpc("voice_checkin_advertised"),
  ]);
  return (r: Release) => (r.requires !== "cycle" || cycle.data === true) && (r.requires !== "chatReply" || chat.data === true)
    && (r.requires !== "voiceCheckin" || voice.data === true);
}

/** Neuerungen eines Monats (YYYY-MM) in einer Sprache. */
export async function releasesOf(month: string, locale: Locale) {
  const ok = await releaseFilter();
  return CHANGELOG[locale].filter((r) => r.date.startsWith(month) && ok(r));
}

export function monthLabel(month: string, locale: Locale) {
  return new Intl.DateTimeFormat(intlTag(locale), { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`));
}

/** Text der Newsletter-Mail (Klartext; das HTML-Layout setzt der Versand darum). */
export function newsletterBody(locale: Locale, month: string, releases: Release[], token: string | null) {
  const t = createTranslator(messagesFor(locale));
  const { shown, more } = newsletterTitles(releases.map((r) => r.title));
  const lines = [
    t("accountExtra.newsletter.mail.intro", { product: brand.productName, month: monthLabel(month, locale) }),
    "",
    ...shown.map((title) => `• ${title}`),
    ...(more > 0 ? [t("accountExtra.newsletter.mail.more", { count: more })] : []),
    "",
    t("accountExtra.newsletter.mail.all", { link: `${site()}/neuerungen` }),
    "",
    t("accountExtra.newsletter.mail.outro", { product: brand.productName }),
  ];
  if (token) lines.push("", "—", t("accountExtra.newsletter.mail.unsubscribe", { product: brand.productName, link: unsubscribePageUrl(token) }));
  return lines.join("\n");
}

/**
 * Job-Schritt: Am 1. eines Monats ab 9 Uhr (Berlin) die Neuerungen des Vormonats einmalig einplanen.
 * Doppelversand verhindert newsletter_issues (Monat als Primärschlüssel).
 */
export async function queueMonthlyNewsletter(now = new Date()) {
  const month = newsletterMonth(now);
  if (!month || month < NEWSLETTER_FIRST_MONTH) return "skip";
  const byLocale = Object.fromEntries(await Promise.all(locales.map(async (l) => [l, await releasesOf(month, l)] as const))) as Record<Locale, Release[]>;
  const db = createServiceClient();
  const { data, error } = await db.rpc("claim_newsletter_issue", { p_month: `${month}-01`, p_releases: byLocale.de.length });
  if (error) return "error";
  const recipients = data ?? [];
  if (!recipients.length) return 0;
  // Gestaffelt einplanen, damit Transaktions-Mails (Einladungen, Passwort) nicht hinter dem Newsletter warten
  const base = Date.now();
  const rows = recipients.map((r, i) => {
    const locale = (locales as readonly string[]).includes(r.locale) ? (r.locale as Locale) : "de";
    return {
      to_user_id: r.user_id, locale,
      subject_key: "emails.newsletter.subject",
      subject_params: { product: brand.productName, month: monthLabel(month, locale), unsub: unsubscribeApiUrl(r.token) },
      body: newsletterBody(locale, month, byLocale[locale], r.token),
      next_attempt_at: new Date(base + Math.floor(i / 25) * 10 * 60_000).toISOString(),
    };
  });
  let queued = 0;
  for (let i = 0; i < rows.length; i += 500) {
    const { error: e } = await db.from("email_outbox").insert(rows.slice(i, i + 500));
    if (!e) queued += Math.min(500, rows.length - i);
  }
  await db.from("newsletter_issues").update({ recipients: queued }).eq("month", `${month}-01`);
  return queued;
}
