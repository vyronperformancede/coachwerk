"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type Stripe from "stripe";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { requireSuperAdmin } from "@/server/auth";
import { getStripe } from "@/lib/stripe";
import { rateLimit } from "@/lib/rate-limit";
import { normalizePromoCode } from "@/lib/promo";
import { stripeLivemode } from "@/server/promo";
import type { ActionState } from "@/lib/action-state";

const schema = z.object({
  code: z.string().transform((v, ctx) => normalizePromoCode(v) ?? (ctx.addIssue({ code: "custom", message: "promo.admin.errors.code" }), z.NEVER)),
  campaign: z.string().trim().min(1).max(80),
  audience: z.enum(["all", "coach", "self"]),
  type: z.enum(["percent", "amount"]),
  value: z.coerce.number().positive(),
  duration: z.enum(["once", "repeating", "forever"]),
  months: z.coerce.number().int().min(1).max(36).optional(),
  maxRedemptions: z.coerce.number().int().min(1).max(100000).optional(),
  expiresOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  firstTimeOnly: z.boolean(),
}).superRefine((d, ctx) => {
  if (d.type === "percent" && d.value > 100) ctx.addIssue({ code: "custom", path: ["value"], message: "promo.admin.errors.percent" });
  if (d.type === "amount" && Math.round(d.value * 100) !== d.value * 100) ctx.addIssue({ code: "custom", path: ["value"], message: "promo.admin.errors.amount" });
  if (d.duration === "repeating" && !d.months) ctx.addIssue({ code: "custom", path: ["months"], message: "promo.admin.errors.months" });
});

const opt = (v: FormDataEntryValue | null) => (typeof v === "string" && v.trim() !== "" ? v.trim() : undefined);

/** Stripe-Produkte der Tarife einer Kundengruppe (Coach- bzw. Nutzer-Tarife), damit der Code nur dort greift. */
async function productsFor(stripe: Stripe, audience: "coach" | "self"): Promise<string[]> {
  const db = createServiceClient();
  const planAudience = audience === "self" ? "consumer" : "coach";
  const [{ data: prices }, { data: variants }] = await Promise.all([
    db.from("plan_prices").select("stripe_price_id, plan:subscription_plans!inner(audience)").eq("plan.audience", planAudience).not("stripe_price_id", "is", null),
    db.from("plan_price_variants").select("stripe_price_id, plan:subscription_plans!inner(audience)").eq("plan.audience", planAudience).not("stripe_price_id", "is", null),
  ]);
  const ids = [...new Set([...(prices ?? []), ...(variants ?? [])].map((p) => p.stripe_price_id!).filter(Boolean))];
  const products = new Set<string>();
  for (const id of ids) {
    try {
      const p = await stripe.prices.retrieve(id);
      products.add(typeof p.product === "string" ? p.product : p.product.id);
    } catch { /* Preis aus anderem Modus (Test/Live) – überspringen */ }
  }
  return [...products];
}

/** Super-Admin: Gutschein anlegen. Coupon + Promotion-Code entstehen in Stripe; Kampagnenname bleibt intern. */
export async function createPromoCodeAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireSuperAdmin();
  const parsed = schema.safeParse({
    code: form.get("code") ?? "", campaign: form.get("campaign") ?? "", audience: form.get("audience"), type: form.get("type"),
    value: String(form.get("value") ?? "").replace(",", "."), duration: form.get("duration"),
    months: form.get("duration") === "repeating" ? opt(form.get("months")) : undefined,
    maxRedemptions: opt(form.get("maxRedemptions")), expiresOn: opt(form.get("expiresOn")), firstTimeOnly: form.get("firstTimeOnly") === "on",
  });
  if (!parsed.success) {
    const specific = parsed.error.issues.find((i) => i.message.startsWith("promo."));
    return { error: specific?.message ?? "errors.validation" };
  }
  const d = parsed.data;
  if (!rateLimit(`promo-admin:${user.id}`, 20, 60_000)) return { error: "errors.rateLimited" };
  const stripe = getStripe();
  if (!stripe) return { error: "billing.errors.notConfigured" };
  // Ablauf am Ende des gewählten Tages (Europe/Berlin ≈ 23:59 UTC+1); muss in der Zukunft liegen
  const expiresAt = d.expiresOn ? Math.floor(new Date(`${d.expiresOn}T22:59:59Z`).getTime() / 1000) : undefined;
  if (expiresAt && expiresAt <= Date.now() / 1000) return { error: "promo.admin.errors.expires" };

  const supabase = await createClient();
  const { data: dup } = await createServiceClient().from("promo_codes").select("id").eq("code", d.code).eq("livemode", stripeLivemode()).eq("active", true).limit(1);
  if (dup?.length) return { error: "promo.admin.errors.duplicate" };

  let coupon: Stripe.Coupon | null = null;
  try {
    const products = d.audience === "all" ? [] : await productsFor(stripe, d.audience);
    if (d.audience !== "all" && !products.length) return { error: "promo.admin.errors.noProducts" };
    coupon = await stripe.coupons.create({
      // Name erscheint auf Rechnung und Bezahlseite: nur der Code, kein Kampagnen- oder Personenname
      name: d.code,
      ...(d.type === "percent" ? { percent_off: d.value } : { amount_off: Math.round(d.value * 100), currency: "eur" }),
      duration: d.duration,
      ...(d.duration === "repeating" ? { duration_in_months: d.months } : {}),
      ...(products.length ? { applies_to: { products } } : {}),
      metadata: { source: "admin_promo_codes" },
    });
    const promo = await stripe.promotionCodes.create({
      promotion: { type: "coupon", coupon: coupon.id },
      code: d.code,
      ...(d.maxRedemptions ? { max_redemptions: d.maxRedemptions } : {}),
      ...(expiresAt ? { expires_at: expiresAt } : {}),
      restrictions: { first_time_transaction: d.firstTimeOnly },
      metadata: { source: "admin_promo_codes" },
    });
    const { error } = await supabase.rpc("admin_create_promo_code", {
      p: {
        code: d.code, campaign: d.campaign, audience: d.audience,
        percent_off: d.type === "percent" ? d.value : null, amount_off_cents: d.type === "amount" ? Math.round(d.value * 100) : null,
        currency: "EUR", duration: d.duration, duration_months: d.duration === "repeating" ? d.months : null,
        max_redemptions: d.maxRedemptions ?? null, expires_at: expiresAt ? new Date(expiresAt * 1000).toISOString() : null,
        first_time_only: d.firstTimeOnly, livemode: promo.livemode, stripe_coupon_id: coupon.id, stripe_promotion_code_id: promo.id,
      },
    });
    if (error) {
      // Aufräumen, damit kein Code in Stripe ohne Eintrag hier aktiv bleibt
      await stripe.promotionCodes.update(promo.id, { active: false }).catch(() => undefined);
      await stripe.coupons.del(coupon.id).catch(() => undefined);
      return { error: error.code === "23505" ? "promo.admin.errors.duplicate" : "errors.generic" };
    }
  } catch (e) {
    if (coupon) await stripe.coupons.del(coupon.id).catch(() => undefined);
    const msg = e && typeof e === "object" ? String((e as { message?: string }).message ?? "") : "";
    return { error: /already exists|in use/i.test(msg) ? "promo.admin.errors.duplicate" : "billing.errors.stripe" };
  }
  revalidatePath("/admin/gutscheine");
  return { ok: true, message: "promo.admin.created", data: { code: d.code } };
}

/** Super-Admin: Gutschein deaktivieren bzw. wieder aktivieren (in Stripe und hier). */
export async function setPromoCodeActiveAction(form: FormData): Promise<void> {
  await requireSuperAdmin();
  const parsed = z.object({ id: z.string().uuid(), active: z.enum(["true", "false"]) }).safeParse({ id: form.get("id"), active: form.get("active") });
  if (!parsed.success) return;
  const active = parsed.data.active === "true";
  const stripe = getStripe();
  if (!stripe) return;
  const supabase = await createClient();
  const { data: row } = await createServiceClient().from("promo_codes").select("stripe_promotion_code_id").eq("id", parsed.data.id).maybeSingle();
  if (!row) return;
  try {
    // Zuerst Stripe: ein in Stripe noch aktiver Code darf hier nicht als inaktiv erscheinen
    await stripe.promotionCodes.update(row.stripe_promotion_code_id, { active });
  } catch {
    return;
  }
  await supabase.rpc("admin_set_promo_code_active", { p_id: parsed.data.id, p_active: active });
  revalidatePath("/admin/gutscheine");
}
