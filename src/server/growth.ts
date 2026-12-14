import "server-only";
import { createServiceClient } from "@/lib/supabase/server";
import { getStripe } from "@/lib/stripe";
import { createTranslator } from "@/i18n/translate";
import { messagesFor } from "@/i18n/dictionaries";
import { toLocale } from "@/i18n/config";
import { formatDate, formatMoney } from "@/i18n/format";
import { publicEnv } from "@/lib/env";
import { brand } from "@/config/brand";
import { parseSteps, trialReminderEmail } from "@/lib/growth";

async function referralEnabled(db: ReturnType<typeof createServiceClient>) {
  const { data } = await db.from("feature_flags").select("enabled").eq("key", "referral.program").maybeSingle();
  return data?.enabled === true;
}

/**
 * Empfehlungsprogramm: qualifizierte Empfehlungen als Stripe-Kundenguthaben gutschreiben
 * (ein Monatsbeitrag des aktuellen Tarifs der werbenden Person). Idempotent über den Idempotency-Key je Empfehlung.
 */
export async function processReferralRewards(limit = 20) {
  const db = createServiceClient();
  const { data, error } = await db.rpc("referral_due_rewards", { p_limit: limit });
  if (error) return "error";
  if (!data?.length) return { rewarded: 0 };
  const stripe = getStripe();
  if (!stripe) return { rewarded: 0, skipped: data.length };
  const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  let rewarded = 0, failed = 0, ineligible = 0;
  for (const r of data) {
    try {
      // Missbrauch: gleiche Zahlungsmethode (Karte/SEPA) bei werbender und geworbener Organisation → keine Gutschrift
      if (r.referred_stripe_customer_id && (await samePaymentMethod(stripe, r.stripe_customer_id, r.referred_stripe_customer_id))) {
        const { error: e } = await db.rpc("mark_referral_ineligible", { p_id: r.referral_id, p_reason: "same_payment" });
        if (e) throw new Error("ineligible");
        ineligible++;
        continue;
      }
      const txn = await stripe.customers.createBalanceTransaction(
        r.stripe_customer_id,
        // Negativer Betrag = Guthaben, wird mit den nächsten Rechnungen verrechnet. Beschreibung ohne Personenbezug.
        { amount: -r.amount_cents, currency: r.currency.toLowerCase(), description: "Empfehlungsprogramm: 1 Gratismonat" },
        { idempotencyKey: `referral-reward-${r.referral_id}` },
      );
      const { error: e } = await db.rpc("complete_referral_reward", {
        p_id: r.referral_id, p_org: r.reward_org_id, p_cents: r.amount_cents, p_currency: r.currency, p_txn: txn.id,
      });
      if (e) throw new Error("complete");
      const { data: profile } = await db.from("profiles").select("locale").eq("id", r.referrer_user_id).maybeSingle();
      const locale = toLocale(profile?.locale);
      const t = createTranslator(messagesFor(locale));
      const { data: org } = await db.from("organizations").select("kind").eq("id", r.reward_org_id).maybeSingle();
      await db.from("email_outbox").insert({
        organization_id: r.reward_org_id, to_user_id: r.referrer_user_id, locale,
        subject_key: "emails.referral.subject", subject_params: { product: brand.productName },
        body: t("emails.referral.body", {
          product: brand.productName, amount: formatMoney(r.amount_cents, locale, r.currency),
          link: `${site}${org?.kind === "personal" ? "/kunde/empfehlen" : "/app/empfehlen"}`,
        }),
      });
      rewarded++;
    } catch {
      // Keine Kunden- oder Betragsdaten ins Log; nächster Lauf versucht es erneut (Idempotency-Key verhindert Doppelbuchung)
      failed++;
    }
  }
  return { rewarded, failed, ineligible };
}

/** Fingerabdrücke der hinterlegten Zahlungsmethoden (Karte, SEPA) – nur zum Vergleich, nicht gespeichert. */
async function paymentFingerprints(stripe: NonNullable<ReturnType<typeof getStripe>>, customer: string) {
  const list = await stripe.customers.listPaymentMethods(customer, { limit: 50 });
  const out = new Set<string>();
  for (const pm of list.data) {
    const fp = pm.card?.fingerprint ?? pm.sepa_debit?.fingerprint ?? null;
    if (fp) out.add(`${pm.type}:${fp}`);
  }
  return out;
}

async function samePaymentMethod(stripe: NonNullable<ReturnType<typeof getStripe>>, a: string, b: string) {
  if (a === b) return true;
  const [fa, fb] = await Promise.all([paymentFingerprints(stripe, a), paymentFingerprints(stripe, b)]);
  for (const fp of fa) if (fb.has(fp)) return true;
  return false;
}

/** Erinnerungs-E-Mails an Tag 3 und Tag 6 der Testphase (Inhaber bzw. Selbst-Tracker). */
export async function sendTrialReminders(limit = 100) {
  const db = createServiceClient();
  const { data, error } = await db.rpc("claim_trial_reminders", { p_limit: limit });
  if (error) return "error";
  if (!data?.length) return { queued: 0 };
  const referral = await referralEnabled(db);
  const site = publicEnv.NEXT_PUBLIC_SITE_URL;
  let queued = 0;
  for (const r of data) {
    const locale = toLocale(r.locale);
    const t = createTranslator(messagesFor(locale));
    const { subjectKey, body } = trialReminderEmail(t, {
      kind: r.kind === "personal" ? "personal" : "coach",
      stage: r.stage === 6 ? 6 : 3,
      trialEnd: r.trial_end,
      steps: parseSteps(r.steps),
      site,
      product: brand.productName,
      date: formatDate(r.trial_end, locale),
      referral,
    });
    const { error: e } = await db.from("email_outbox").insert({
      organization_id: r.organization_id, to_user_id: r.user_id, locale, subject_key: subjectKey, subject_params: { product: brand.productName }, body,
    });
    if (!e) queued++;
  }
  return { queued };
}
