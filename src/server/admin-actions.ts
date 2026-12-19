"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { requireSuperAdmin } from "@/server/auth";
import { CONSUMER_FEATURES, FEATURES } from "@/server/billing";
import type { ActionState } from "@/lib/action-state";
import { deleteAccount } from "@/server/account-deletion";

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
  video_storage_mb: optInt(0), ai_requests_month: optInt(0), api_requests_day: optInt(0),
  sort: z.coerce.number().int().min(0).max(1000),
  is_public: z.boolean(),
  contact_sales: z.boolean(),
  features: z.array(z.enum([...FEATURES, ...CONSUMER_FEATURES])).max(FEATURES.length + CONSUMER_FEATURES.length),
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
  // Funktionen je Tarif-Gruppe: Nutzer-Tarife nur Nutzer-Funktionen, Coach-Tarife immer mit Grundfunktionen
  const { data: current } = await supabase.from("subscription_plans").select("audience").eq("id", d.id).maybeSingle();
  if (!current) return { error: "errors.generic" };
  const consumer = current.audience === "consumer";
  const features = consumer
    ? d.features.filter((f): f is (typeof CONSUMER_FEATURES)[number] => (CONSUMER_FEATURES as readonly string[]).includes(f))
    : ["core", ...d.features.filter((f) => (FEATURES as readonly string[]).includes(f))];
  const { error } = await supabase.from("subscription_plans").update({
    name: d.name, description: d.description, max_active_clients: d.max_active_clients, max_staff: d.max_staff, storage_mb: d.storage_mb,
    video_storage_mb: d.video_storage_mb, ai_requests_month: d.ai_requests_month, api_requests_day: d.api_requests_day,
    sort: d.sort, is_public: d.is_public, contact_sales: consumer ? false : d.contact_sales, features: Array.from(new Set<string>(features)),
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

// ---------------------------------------------------------------------
// Organisationen, Benutzer, System (Phase 26) – jede Aktion prüft Super-Admin + 2FA (App und DB)
// ---------------------------------------------------------------------
const reasonSchema = z.string().trim().min(5).max(500);

function adminError(message?: string) {
  const m = message ?? "";
  if (m.includes("reason_required")) return "admin.errors.reason";
  if (m.includes("cannot_lock_self")) return "admin.errors.lockSelf";
  if (m.includes("invalid_setting")) return "errors.validation";
  return "errors.generic";
}

export async function setOrganizationStatusAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireSuperAdmin();
  const parsed = z.object({ org: z.uuid(), status: z.enum(["active", "suspended"]), reason: reasonSchema })
    .safeParse({ org: form.get("org"), status: form.get("status"), reason: form.get("reason") });
  if (!parsed.success) return { error: "admin.errors.reason" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_organization_status", { p_org: parsed.data.org, p_status: parsed.data.status, p_reason: parsed.data.reason });
  if (error) return { error: adminError(error.message) };
  revalidatePath("/admin/organisationen");
  return { ok: true, message: parsed.data.status === "suspended" ? "admin.orgs.suspended" : "admin.orgs.activated" };
}

export async function saveOverridesAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireSuperAdmin();
  const parsed = z.object({
    org: z.uuid(), max_active_clients: optInt(0), max_staff: optInt(1), storage_mb: optInt(0),
    video_storage_mb: optInt(0), ai_requests_month: optInt(0), api_requests_day: optInt(0),
    extra_features: z.array(z.enum(FEATURES)).max(FEATURES.length), note: z.string().trim().max(500).optional().transform((v) => v || null),
  }).safeParse({ ...Object.fromEntries(form), extra_features: form.getAll("extra_features") });
  if (!parsed.success) return { error: "errors.validation" };
  const { org, ...values } = parsed.data;
  const supabase = await createClient();
  const empty = values.max_active_clients == null && values.max_staff == null && values.storage_mb == null && values.video_storage_mb == null
    && values.ai_requests_month == null && values.api_requests_day == null && values.extra_features.length === 0 && !values.note;
  const { error } = empty
    ? await supabase.from("organization_entitlement_overrides").delete().eq("organization_id", org)
    : await supabase.from("organization_entitlement_overrides").upsert({ organization_id: org, ...values });
  if (error) return { error: "errors.generic" };
  revalidatePath("/admin/organisationen");
  return { ok: true, message: "admin.orgs.overridesSaved" };
}

// ---------------------------------------------------------------------
// Tarif ohne Stripe vergeben / Testphase verlängern (nur Super-Admin, Begründung Pflicht, Audit-Log in der DB)
// ---------------------------------------------------------------------
function billingAdminError(message?: string) {
  const m = message ?? "";
  if (m.includes("stripe_subscription_active")) return "admin.grants.errors.stripe";
  if (m.includes("not_trialing")) return "admin.grants.errors.notTrialing";
  if (m.includes("invalid_date")) return "admin.grants.errors.date";
  if (m.includes("no_grant")) return "admin.grants.errors.noGrant";
  return adminError(m);
}
const reasonError = (issues: { path: PropertyKey[] }[]) => (issues.some((i) => i.path[0] === "reason") ? "admin.errors.reason" : "errors.validation");

export async function grantPlanAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireSuperAdmin();
  const parsed = z.object({
    org: z.uuid(), plan: z.string().regex(/^[a-z0-9_]{2,40}$/), reason: reasonSchema,
    until: z.preprocess((v) => (v === "" || v == null ? null : v), z.iso.date().nullable()),
  }).safeParse({ org: form.get("org"), plan: form.get("plan"), reason: form.get("reason"), until: form.get("until") });
  if (!parsed.success) return { error: reasonError(parsed.error.issues) };
  const supabase = await createClient();
  // p_until NULL = unbefristet
  const { error } = await supabase.rpc("admin_grant_plan", { p_org: parsed.data.org, p_plan: parsed.data.plan, p_until: parsed.data.until as string, p_reason: parsed.data.reason });
  if (error) return { error: billingAdminError(error.message) };
  revalidatePath("/admin/organisationen");
  return { ok: true, message: "admin.grants.granted" };
}

export async function extendTrialAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireSuperAdmin();
  const parsed = z.object({ org: z.uuid(), days: z.coerce.number().int().min(1).max(365), reason: reasonSchema })
    .safeParse({ org: form.get("org"), days: form.get("days"), reason: form.get("reason") });
  if (!parsed.success) return { error: reasonError(parsed.error.issues) };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_extend_trial", { p_org: parsed.data.org, p_days: parsed.data.days, p_reason: parsed.data.reason });
  if (error) return { error: billingAdminError(error.message) };
  revalidatePath("/admin/organisationen");
  return { ok: true, message: "admin.grants.extended" };
}

export async function endGrantAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireSuperAdmin();
  const parsed = z.object({ org: z.uuid(), reason: reasonSchema }).safeParse({ org: form.get("org"), reason: form.get("reason") });
  if (!parsed.success) return { error: "admin.errors.reason" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_end_grant", { p_org: parsed.data.org, p_reason: parsed.data.reason });
  if (error) return { error: billingAdminError(error.message) };
  revalidatePath("/admin/organisationen");
  return { ok: true, message: "admin.grants.ended" };
}

export async function setUserLockAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireSuperAdmin();
  const parsed = z.object({ user: z.uuid(), locked: z.enum(["1", "0"]), reason: reasonSchema })
    .safeParse({ user: form.get("user"), locked: form.get("locked"), reason: form.get("reason") });
  if (!parsed.success) return { error: "admin.errors.reason" };
  const locked = parsed.data.locked === "1";
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_user_lock", { p_user: parsed.data.user, p_locked: locked, p_reason: parsed.data.reason });
  if (error) return { error: adminError(error.message) };
  // Zusätzlich Anmeldung in Supabase Auth sperren (verhindert neue Sitzungen und Token-Erneuerung)
  const service = createServiceClient();
  const ban = await service.auth.admin.updateUserById(parsed.data.user, { ban_duration: locked ? "876000h" : "none" });
  if (ban.error) return { error: "admin.errors.authBan" };
  revalidatePath("/admin/benutzer");
  return { ok: true, message: locked ? "admin.users.locked" : "admin.users.unlocked" };
}

export async function saveSystemNoticeAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireSuperAdmin();
  const parsed = z.object({
    maintenance: z.boolean(), maintenanceMessage: z.string().trim().max(500),
    announcement: z.boolean(), announcementMessage: z.string().trim().max(500), tone: z.enum(["info", "warning", "success"]),
    promotionCodes: z.boolean(),
  }).safeParse({
    maintenance: form.get("maintenance") === "on", maintenanceMessage: form.get("maintenanceMessage") ?? "",
    announcement: form.get("announcement") === "on", announcementMessage: form.get("announcementMessage") ?? "", tone: form.get("tone") ?? "info",
    promotionCodes: form.get("promotionCodes") === "on",
  });
  if (!parsed.success) return { error: "errors.validation" };
  const d = parsed.data;
  if (d.announcement && !d.announcementMessage) return { error: "admin.system.announcementEmpty" };
  const supabase = await createClient();
  const rows: { key: string; value: Record<string, string | boolean> }[] = [
    { key: "system.maintenance", value: { enabled: d.maintenance, message: d.maintenanceMessage } },
    { key: "system.announcement", value: { enabled: d.announcement, message: d.announcementMessage, tone: d.tone } },
    { key: "billing.promotion_codes", value: { enabled: d.promotionCodes } },
  ];
  for (const r of rows) {
    const { error } = await supabase.from("system_settings").upsert(r);
    if (error) return { error: adminError(error.message) };
  }
  revalidatePath("/admin/system");
  return { ok: true, message: "admin.system.saved" };
}

/** Veröffentlichung der Preise im Produktivbetrieb (eigene Entscheidung des Betreibers, im Audit-Log protokolliert). */
export async function savePricesPublishedAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireSuperAdmin();
  const enabled = form.get("published") === "on";
  const supabase = await createClient();
  const { error } = await supabase.from("system_settings").upsert({ key: "billing.prices_published", value: { enabled } });
  if (error) return { error: adminError(error.message) };
  revalidatePath("/admin/tarife");
  revalidatePath("/preise");
  revalidatePath("/app/einstellungen/abo");
  return { ok: true, message: "admin.pricing.saved" };
}

export async function saveFeatureFlagAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireSuperAdmin();
  const parsed = z.object({ key: z.string().regex(/^[a-z0-9_.]{2,60}$/), description: z.string().trim().max(300), enabled: z.boolean() })
    .safeParse({ key: form.get("key"), description: form.get("description") ?? "", enabled: form.get("enabled") === "on" });
  if (!parsed.success) return { error: "admin.flags.invalidKey" };
  const supabase = await createClient();
  const { error } = await supabase.from("feature_flags").upsert({ ...parsed.data, updated_at: new Date().toISOString() });
  if (error) return { error: "errors.generic" };
  revalidatePath("/admin/system");
  return { ok: true, message: "admin.flags.saved" };
}

export async function updatePrivacyRequestAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireSuperAdmin();
  const parsed = z.object({ id: z.uuid(), status: z.enum(["open", "in_progress", "completed", "rejected"]) })
    .safeParse({ id: form.get("id"), status: form.get("status") });
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("privacy_requests")
    .update({ status: parsed.data.status, completed_at: ["completed", "rejected"].includes(parsed.data.status) ? new Date().toISOString() : null })
    .eq("id", parsed.data.id).is("organization_id", null).select("id");
  if (error || !data?.length) return { error: "errors.forbidden" };
  revalidatePath("/admin/datenschutz");
  return { ok: true, message: "admin.privacy.saved" };
}

/** Super-Admin: Konto zu einem offenen Plattform-Löschantrag sofort löschen (gleiche Sperren wie in der Selbstbedienung). */
export async function adminDeleteAccountAction(id: string): Promise<ActionState> {
  await requireSuperAdmin();
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return { error: "errors.validation" };
  const db = createServiceClient();
  const { data: req } = await db.from("privacy_requests").select("user_id").eq("id", parsed.data).is("organization_id", null).eq("kind", "erasure").maybeSingle();
  if (!req?.user_id) return { error: "errors.forbidden" };
  const result = await deleteAccount(db, req.user_id);
  if (!result.ok) return { error: "blocks" in result ? "admin.privacy.deleteBlocked" : "errors.generic" };
  revalidatePath("/admin/datenschutz");
  return { ok: true, message: "admin.privacy.deleted" };
}

export async function updateContactRequestAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireSuperAdmin();
  const parsed = z.object({ id: z.uuid(), status: z.enum(["new", "in_progress", "done", "spam"]) }).safeParse({ id: form.get("id"), status: form.get("status") });
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("contact_requests").update({ status: parsed.data.status }).eq("id", parsed.data.id).select("id");
  if (error || !data?.length) return { error: "errors.forbidden" };
  revalidatePath("/admin/kontakt");
  return { ok: true, message: "admin.contact.saved" };
}
