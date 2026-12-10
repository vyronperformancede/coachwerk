"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireSuperAdmin } from "@/server/auth";
import { FEATURES } from "@/server/billing";
import type { ActionState } from "@/lib/action-state";

// Zusatzpakete und Preisvarianten (§33) – ausschließlich Super-Admin (App + RLS). Keine Preise ohne Eingabe.

const nonNegInt = z.preprocess((v) => (v === "" || v == null ? 0 : v), z.coerce.number().int().min(0).max(10_000_000));
const optCents = z.preprocess((v) => {
  if (v === "" || v == null) return null;
  const n = Number(String(v).replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
}, z.number().int().min(0).max(100_000_000).nullable());
const optStripePrice = z.preprocess((v) => (v === "" || v == null ? null : String(v).trim()), z.string().regex(/^price_[A-Za-z0-9]+$/).nullable());
const optText = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);
/** Datum (JJJJ-MM-TT), leer = null */
const optDate = z.preprocess((v) => (v === "" || v == null ? null : v), z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable());

function done(message: string): ActionState {
  revalidatePath("/admin/tarife");
  revalidatePath("/admin/organisationen");
  revalidatePath("/app/einstellungen/abo");
  return { ok: true, message };
}

const addonSchema = z.object({
  id: z.uuid().optional(),
  key: z.string().trim().regex(/^[a-z0-9_]{2,40}$/),
  name: z.string().trim().min(1).max(80),
  description: optText(1000),
  extra_active_clients: nonNegInt, extra_staff: nonNegInt, extra_storage_mb: nonNegInt,
  extra_video_storage_mb: nonNegInt, extra_ai_requests_month: nonNegInt, extra_api_requests_day: nonNegInt,
  features: z.array(z.enum(FEATURES)).max(FEATURES.length),
  amount_cents: optCents,
  interval: z.enum(["month", "year", "once"]),
});

export async function saveAddonAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireSuperAdmin();
  const raw = Object.fromEntries(form);
  const parsed = addonSchema.safeParse({ ...raw, id: raw.id || undefined, features: form.getAll("features") });
  if (!parsed.success) return { error: "errors.validation" };
  const { id, ...values } = parsed.data;
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("plan_addons").update(values).eq("id", id)
    : await supabase.from("plan_addons").insert(values);
  if (error) return { error: error.code === "23505" ? "planExtras.errors.keyTaken" : "errors.generic" };
  return done("planExtras.addonSaved");
}

export async function archiveAddonAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireSuperAdmin();
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("plan_addons").update({ archived_at: new Date().toISOString() }).eq("id", id.data);
  if (error) return { error: "errors.generic" };
  return done("planExtras.addonArchived");
}

export async function assignAddonAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireSuperAdmin();
  const parsed = z.object({
    org: z.uuid(), addon: z.uuid(), quantity: z.coerce.number().int().min(1).max(100), ends_on: optDate, note: optText(500),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("organization_addons").insert({
    organization_id: d.org, addon_id: d.addon, quantity: d.quantity, note: d.note, created_by: user.id,
    ends_at: d.ends_on ? new Date(`${d.ends_on}T23:59:59Z`).toISOString() : null,
  });
  if (error) return { error: error.code === "23514" ? "planExtras.errors.endDate" : "errors.generic" };
  return done("planExtras.assigned");
}

export async function removeOrgAddonAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireSuperAdmin();
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("organization_addons").delete().eq("id", id.data);
  if (error) return { error: "errors.generic" };
  return done("planExtras.removed");
}

const variantSchema = z.object({
  id: z.uuid().optional(),
  plan_id: z.uuid(),
  interval: z.enum(["month", "year"]),
  kind: z.enum(["intro", "legacy"]),
  label: z.string().trim().min(1).max(80),
  amount_cents: optCents,
  stripe_price_id: optStripePrice,
  starts_on: optDate, ends_on: optDate,
  is_active: z.boolean(),
  note: optText(500),
});

export async function savePriceVariantAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireSuperAdmin();
  const raw = Object.fromEntries(form);
  const parsed = variantSchema.safeParse({ ...raw, id: raw.id || undefined, is_active: form.get("is_active") === "on" });
  if (!parsed.success) {
    return { error: parsed.error.issues.some((i) => i.path[0] === "stripe_price_id") ? "admin.errors.stripePrice" : "errors.validation" };
  }
  const { id, starts_on, ends_on, ...v } = parsed.data;
  // Aktivierung nur mit Betrag UND Stripe-Preis-ID
  if (v.is_active && (v.amount_cents == null || v.stripe_price_id == null)) return { error: "admin.errors.priceNeedsId" };
  const values = {
    ...v,
    starts_at: starts_on ? new Date(`${starts_on}T00:00:00Z`).toISOString() : null,
    ends_at: ends_on ? new Date(`${ends_on}T23:59:59Z`).toISOString() : null,
  };
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("plan_price_variants").update(values).eq("id", id)
    : await supabase.from("plan_price_variants").insert(values);
  if (error) {
    if (error.code === "23505") return { error: "admin.errors.stripePrice" };
    if (error.code === "23514") return { error: "planExtras.errors.endDate" };
    return { error: "errors.generic" };
  }
  return done("planExtras.variantSaved");
}

export async function deletePriceVariantAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireSuperAdmin();
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("plan_price_variants").delete().eq("id", id.data);
  if (error) return { error: "errors.generic" };
  return done("planExtras.variantDeleted");
}

export async function assignLegacyPriceAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireSuperAdmin();
  const parsed = z.object({ org: z.uuid(), variant: z.union([z.uuid(), z.literal("")]), note: optText(500) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = parsed.data.variant === ""
    ? await supabase.from("organization_price_assignments").delete().eq("organization_id", parsed.data.org)
    : await supabase.from("organization_price_assignments").upsert({
      organization_id: parsed.data.org, variant_id: parsed.data.variant, note: parsed.data.note, created_by: user.id,
    });
  if (error) return { error: error.code === "23514" ? "planExtras.errors.notLegacy" : "errors.generic" };
  return done(parsed.data.variant === "" ? "planExtras.legacyRemoved" : "planExtras.legacySaved");
}
