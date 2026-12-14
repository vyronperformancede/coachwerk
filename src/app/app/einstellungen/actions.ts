"use server";

import { demoBlocked, isDemoSession } from "@/server/demo";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getMemberships, requirePermission, requireStaff, requireUser } from "@/server/auth";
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

export async function requestDeletionAction(): Promise<ActionState> {
  const demo = await demoBlocked();
  if (demo) return demo;
  const user = await requireUser();
  const supabase = await createClient();
  // Kunden: Anfrage an jede Organisation, die ihre Coaching-Daten verantwortet (Coach ist Verantwortlicher),
  // zusätzlich eine Anfrage an die Plattform für das Benutzerkonto selbst.
  const targets: (string | null)[] = [null, ...(await getMemberships()).filter((m) => m.role === "client").map((m) => m.organizationId)];
  const { data: existing } = await supabase.from("privacy_requests").select("organization_id").eq("user_id", user.id).eq("kind", "erasure").in("status", ["open", "in_progress"]);
  const open = new Set((existing ?? []).map((r) => r.organization_id ?? "platform"));
  for (const org of targets) {
    if (open.has(org ?? "platform")) continue;
    const { error } = await supabase.from("privacy_requests").insert({ user_id: user.id, kind: "erasure", organization_id: org });
    if (error) return { error: "errors.generic" };
  }
  return { ok: true, message: "settings.deleteRequested" };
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
