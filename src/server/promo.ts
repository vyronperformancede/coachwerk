import "server-only";
import type Stripe from "stripe";
import { cookies } from "next/headers";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { normalizePromoCode, parsePromoPreview, promoFits, PROMO_COOKIE, type PromoPreview } from "@/lib/promo";

/** Modus des konfigurierten Stripe-Schlüssels: Live-Codes gelten nur mit Live-Schlüssel, Testcodes nur im Testmodus. */
export const stripeLivemode = () => /^(sk|rk)_live_/.test(process.env.STRIPE_SECRET_KEY ?? "");

export async function promoCodeFromCookie(): Promise<string | null> {
  return normalizePromoCode((await cookies()).get(PROMO_COOKIE)?.value);
}

/** Konditionen eines Codes (öffentliche RPC, ohne Kampagnenname). */
export async function previewPromo(code: string): Promise<PromoPreview | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("promo_code_preview", { p_code: code, p_livemode: stripeLivemode() });
  return parsePromoPreview(data);
}

/** Aktiver Code aus dem Cookie (für Hinweisleiste und Abo-Seite); optional nur, wenn er zur Kundengruppe passt. */
export async function activePromo(kind?: "coach" | "self"): Promise<PromoPreview | null> {
  const code = await promoCodeFromCookie();
  if (!code) return null;
  const p = await previewPromo(code);
  return p && (!kind || promoFits(p, kind)) ? p : null;
}

async function promotionCodesEnabled() {
  const { data } = await createServiceClient().from("system_settings").select("value").eq("key", "billing.promotion_codes").maybeSingle();
  return (data?.value as { enabled?: boolean } | null)?.enabled === true;
}

/**
 * Rabatt-Parameter für die Checkout-Sitzung: gemerkter, gültiger Code → fest hinterlegt (`discounts`);
 * sonst ggf. das Codefeld der Stripe-Bezahlseite (Schalter im Super-Admin). Stripe erlaubt nicht beides zugleich.
 */
export async function checkoutDiscountParams(kind: "coach" | "self"): Promise<Pick<Stripe.Checkout.SessionCreateParams, "discounts" | "allow_promotion_codes">> {
  const code = await promoCodeFromCookie();
  if (code) {
    const { data } = await createServiceClient().from("promo_codes")
      .select("stripe_promotion_code_id, audience, expires_at")
      .eq("code", code).eq("livemode", stripeLivemode()).eq("active", true).maybeSingle();
    if (data && promoFits({ audience: data.audience as PromoPreview["audience"] }, kind) && (!data.expires_at || new Date(data.expires_at) > new Date())) {
      return { discounts: [{ promotion_code: data.stripe_promotion_code_id }] };
    }
  }
  return { allow_promotion_codes: await promotionCodesEnabled() };
}

/** Stripe lehnt einen hinterlegten Code ab (aufgebraucht, abgelaufen, nur für Neukunden …)? */
export const isPromoRejection = (e: unknown) =>
  !!e && typeof e === "object" && (e as { type?: string }).type === "StripeInvalidRequestError"
  && /discount|promotion|coupon/i.test(`${(e as { param?: string }).param ?? ""} ${(e as { message?: string }).message ?? ""}`);

type Db = ReturnType<typeof createServiceClient>;

/** Webhook (checkout.session.completed): Einlösung eines eigenen Codes festhalten – egal ob per Link, Abo-Seite oder Stripe-Codefeld. */
export async function recordPromoRedemption(db: Db, s: Stripe.Checkout.Session, orgId: string) {
  const promoIds = (s.discounts ?? []).map((d) => (typeof d.promotion_code === "string" ? d.promotion_code : d.promotion_code?.id)).filter((v): v is string => !!v);
  if (!promoIds.length || s.mode !== "subscription") return;
  const { data: codes } = await db.from("promo_codes").select("id").in("stripe_promotion_code_id", promoIds);
  const code = codes?.[0];
  if (!code) return;
  const sub = typeof s.subscription === "string" ? s.subscription : s.subscription?.id ?? null;
  const { error } = await db.from("promo_code_redemptions").upsert({
    promo_code_id: code.id, organization_id: orgId, stripe_checkout_session_id: s.id,
    stripe_subscription_id: sub, amount_discount_cents: Math.max(0, s.total_details?.amount_discount ?? 0),
  }, { onConflict: "stripe_checkout_session_id", ignoreDuplicates: true });
  if (error) throw new Error(`promo_redemption:${error.code}`);
}
