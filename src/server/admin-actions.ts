"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireSuperAdmin } from "@/server/auth";
import { FEATURES } from "@/server/billing";
import type { ActionState } from "@/lib/action-state";

const optInt = (min: number) => z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().int().min(min).max(10_000_000).nullable());
/** Eingabe in Euro (Komma oder Punkt) → Cent; leer = nicht freigegeben. */
const optPrice = z.preprocess((v) => {
  if (v === "" || v == null) return null;
  const n = Number(String(v).replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
}, z.number().int().min(0).max(100_000_000).nullable());
const optStripePrice = z.preprocess((v) => (v === "" || v == null ? null : String(v).trim()), z.string().regex(/^price_[A-Za-z0-9]+$/).nullable());

const planSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(2000).optional().transform((v) => v || null),
  max_active_clients: optInt(0),
  max_staff: optInt(1),
  storage_mb: optInt(0),
  sort: z.coerce.number().int().min(0).max(1000),
  is_public: z.boolean(),
  contact_sales: z.boolean(),
  features: z.array(z.enum(FEATURES)).max(FEATURES.length),
  month_amount: optPrice, month_stripe: optStripePrice,
  year_amount: optPrice, year_stripe: optStripePrice,
});

export async function savePlanAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireSuperAdmin();
  const raw = Object.fromEntries(form);
  const parsed = planSchema.safeParse({ ...raw, is_public: form.get("is_public") === "on", contact_sales: form.get("contact_sales") === "on", features: form.getAll("features") });
  if (!parsed.success) {
    const stripeIssue = parsed.error.issues.some((i) => String(i.path[0]).endsWith("_stripe"));
    return { error: stripeIssue ? "admin.errors.stripePrice" : "errors.validation" };
  }
  const d = parsed.data;
  // Kein halb konfigurierter Preis: Betrag und Stripe-Preis-ID nur gemeinsam
  if ((d.month_amount == null) !== (d.month_stripe == null) || (d.year_amount == null) !== (d.year_stripe == null)) {
    if (!d.contact_sales) return { error: "admin.errors.priceNeedsId" };
  }
  const supabase = await createClient();
  const { error } = await supabase.from("subscription_plans").update({
    name: d.name, description: d.description, max_active_clients: d.max_active_clients, max_staff: d.max_staff, storage_mb: d.storage_mb,
    sort: d.sort, is_public: d.is_public, contact_sales: d.contact_sales, features: Array.from(new Set(["core", ...d.features])),
  }).eq("id", d.id);
  if (error) return { error: "errors.generic" };
  if (!d.contact_sales) {
    for (const iv of ["month", "year"] as const) {
      const { error: pErr } = await supabase.from("plan_prices").upsert(
        { plan_id: d.id, interval: iv, amount_cents: d[`${iv}_amount`], stripe_price_id: d[`${iv}_stripe`] },
        { onConflict: "plan_id,interval" },
      );
      if (pErr) return { error: pErr.code === "23505" ? "admin.errors.stripePrice" : "errors.generic" };
    }
  }
  revalidatePath("/admin/tarife");
  revalidatePath("/app/einstellungen/abo");
  return { ok: true, message: "admin.saved" };
}
