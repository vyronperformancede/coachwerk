"use server";

import { demoBlocked, isDemoSession } from "@/server/demo";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { deleteAccount } from "@/server/account-deletion";
import { rateLimit } from "@/lib/rate-limit";
import { requirePermission, requireStaff, requireUser } from "@/server/auth";
import { isNavPath, NAV_ORDER_MAX } from "@/lib/nav-order";
import { LOCALE_COOKIE, locales } from "@/i18n/config";
import { syncAuthLocale } from "@/server/auth-locale";
import type { ActionState } from "@/lib/action-state";

const cookieOpts = { httpOnly: false, sameSite: "lax" as const, path: "/", maxAge: 60 * 60 * 24 * 365 };

export async function updateProfileAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const parsed = z.object({
    full_name: z.string().trim().min(1).max(120),
    locale: z.enum(locales),
    theme: z.enum(["dark", "light"]),
    unit_system: z.enum(["metric", "imperial"]),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update(parsed.data).eq("id", user.id);
  if (error) return { error: "errors.generic" };
  await syncAuthLocale(supabase, parsed.data.locale, user.user_metadata?.locale);
  const jar = await cookies();
  jar.set(LOCALE_COOKIE, parsed.data.locale, cookieOpts);
  jar.set("cw_theme", parsed.data.theme, cookieOpts);
  revalidatePath("/", "layout");
  return { ok: true, message: "common.savedSuccess" };
}

const hex = z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/).or(z.literal("")).transform((v) => (v ? v : null));
const opt = (max: number) => z.string().trim().max(max).transform((v) => (v ? v : null));

export async function updateOrganizationAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await requirePermission("organization.manage");
  const parsed = z.object({
    name: z.string().trim().min(2).max(120),
    legal_name: opt(200), address_line1: opt(200), postal_code: opt(20), city: opt(100), vat_id: opt(40),
    accent_color: hex,
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("organizations").update(parsed.data).eq("id", membership.organizationId);
  if (error) return { error: "errors.generic" };
  await supabase.rpc("log_event", { p_org: membership.organizationId, p_action: "organization.updated", p_entity_type: "organization", p_entity_id: membership.organizationId });
  revalidatePath("/app", "layout");
  return { ok: true, message: "common.savedSuccess" };
}

/** Konto sofort löschen (nach zweistufiger Bestätigung in der Oberfläche). Sperren siehe src/server/account-deletion.ts. */
export async function deleteAccountNowAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const demo = await demoBlocked();
  if (demo) return demo;
  const user = await requireUser();
  if (form.get("confirm") !== "1") return { error: "errors.validation" };
  if (!rateLimit(`delete-account:${user.id}`, 3, 60_000)) return { error: "errors.rateLimited" };
  const result = await deleteAccount(createServiceClient(), user.id);
  if (!result.ok) return { error: "blocks" in result ? "settings.deleteNow.blocked" : "errors.generic" };
  const supabase = await createClient();
  await supabase.auth.signOut().catch(() => undefined);
  redirect("/login?konto=geloescht");
}

export async function withdrawConsentAction(form: FormData) {
  if (await isDemoSession()) return;
  const user = await requireUser();
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return;
  const supabase = await createClient();
  await supabase.from("consent_records").update({ withdrawn_at: new Date().toISOString() }).eq("id", id.data).eq("user_id", user.id).is("withdrawn_at", null);
  revalidatePath("/app/einstellungen");
  revalidatePath("/kunde/einstellungen");
}

/** Anamnesebogen der Organisation konfigurieren (organization.manage). */
export async function saveOnboardingFormAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await requirePermission("organization.manage");
  const parsed = z.object({ intro: z.string().trim().max(2000) }).safeParse({ intro: form.get("intro") ?? "" });
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("onboarding_forms").upsert({
    organization_id: membership.organizationId,
    enabled: form.get("enabled") === "on",
    ask_restrictions: form.get("ask_restrictions") === "on",
    intro: parsed.data.intro || null,
  }, { onConflict: "organization_id" });
  if (error) return { error: "errors.generic" };
  revalidatePath("/app/einstellungen");
  return { ok: true, message: "common.savedSuccess" };
}

/** Persönliche Menü-Reihenfolge speichern (nur eigenes Profil, RLS). reset = Standardreihenfolge. */
export async function saveNavOrderAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { user } = await requireStaff();
  const reset = form.get("reset") === "1";
  const parsed = z.array(z.string().refine(isNavPath)).max(NAV_ORDER_MAX).safeParse(form.getAll("item"));
  if (!parsed.success) return { error: "errors.validation" };
  const order = reset ? null : Array.from(new Set(parsed.data));
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ nav_order: order && order.length > 0 ? order : null }).eq("id", user.id);
  if (error) return { error: "errors.generic" };
  revalidatePath("/app", "layout");
  return { ok: true, message: reset ? "settings.navOrder.resetDone" : "common.savedSuccess" };
}
