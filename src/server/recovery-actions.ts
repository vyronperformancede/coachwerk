"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { generateRecoveryToken } from "@/lib/recovery/token";
import { publicEnv } from "@/lib/env";
import type { ActionState } from "@/lib/action-state";

const PATHS = ["/kunde/erholung", "/kunde/training", "/kunde"];
const revalidate = () => { for (const p of PATHS) revalidatePath(p); };

function mapError(m?: string) {
  if (!m) return "errors.generic";
  if (m.includes("row-level security") || m.includes("recovery_not_enabled") || m.includes("forbidden")) return "recovery.errors.moduleOff";
  return "errors.generic";
}

/** Aktivieren = ausdrückliche Einwilligung in die Verarbeitung der Gesundheitswerte (Art. 9 Abs. 2 lit. a DSGVO). */
export async function enableRecoveryAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { clientId, membership } = await requireClient();
  if (form.get("consent") !== "on") return { error: "recovery.errors.consent" };
  const supabase = await createClient();
  const { error } = await supabase.from("recovery_settings").insert({ client_id: clientId, organization_id: membership.organizationId });
  if (error && !error.message.includes("duplicate key")) return { error: mapError(error.message) };
  revalidate();
  return { ok: true, message: "recovery.enabled" };
}

const optInt = (min: number, max: number) => z.string().trim().transform((v, ctx) => {
  if (!v) return null;
  const n = Number(v.replace(",", "."));
  if (!Number.isFinite(n) || n < min || n > max) { ctx.addIssue({ code: "custom" }); return z.NEVER; }
  return Math.round(n);
});

/** Werte einer Nacht von Hand eintragen (überschreibt den Tag; leere Felder bleiben leer). */
export async function saveRecoveryLogAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { clientId, membership } = await requireClient();
  const parsed = z.object({
    log_date: z.iso.date(),
    sleep_h: optInt(0, 18), sleep_m: optInt(0, 59), resting_hr: optInt(25, 140), hrv_ms: optInt(5, 300),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "recovery.errors.range" };
  const v = parsed.data;
  const today = new Date().toISOString().slice(0, 10);
  if (v.log_date > today) return { error: "errors.validation" };
  const sleep = v.sleep_h == null && v.sleep_m == null ? null : (v.sleep_h ?? 0) * 60 + (v.sleep_m ?? 0);
  if (sleep == null && v.resting_hr == null && v.hrv_ms == null) return { error: "recovery.errors.empty" };
  if (sleep != null && sleep > 1080) return { error: "recovery.errors.range" };
  const supabase = await createClient();
  const { error } = await supabase.from("recovery_logs").upsert({
    organization_id: membership.organizationId, client_id: clientId, log_date: v.log_date,
    sleep_minutes: sleep, resting_hr: v.resting_hr, hrv_ms: v.hrv_ms, source: "manual",
  }, { onConflict: "client_id,log_date" });
  if (error) return { error: mapError(error.message) };
  revalidate();
  return { ok: true, message: "recovery.saved" };
}

export async function deleteRecoveryLogAction(form: FormData) {
  const { clientId } = await requireClient();
  const date = z.iso.date().parse(form.get("log_date"));
  const supabase = await createClient();
  await supabase.from("recovery_logs").delete().eq("client_id", clientId).eq("log_date", date);
  revalidate();
}

export async function saveRecoverySettingsAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { clientId } = await requireClient();
  const supabase = await createClient();
  const { error } = await supabase.from("recovery_settings").update({ adapt_training: form.get("adapt_training") === "on" }).eq("client_id", clientId);
  if (error) return { error: mapError(error.message) };
  revalidate();
  return { ok: true, message: "recovery.settings.saved" };
}

/** Neuer persönlicher Schlüssel für den Apple-Health-Kurzbefehl. Wird genau einmal angezeigt; gespeichert ist nur der Hash. */
export async function createRecoveryTokenAction(): Promise<ActionState> {
  const { clientId } = await requireClient();
  const { token, hash } = generateRecoveryToken();
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_recovery_token", { p_client: clientId, p_hash: hash });
  if (error) return { error: mapError(error.message) };
  revalidatePath("/kunde/erholung");
  return { ok: true, message: "recovery.apple.created", data: { token, url: `${publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")}/api/erholung/apple` } };
}

export async function revokeRecoveryTokenAction() {
  const { clientId } = await requireClient();
  const supabase = await createClient();
  await supabase.rpc("revoke_recovery_token", { p_client: clientId });
  revalidatePath("/kunde/erholung");
}

export async function deleteRecoveryDataAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireClient();
  if (form.get("confirm") !== "on") return { error: "recovery.errors.confirmDelete" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_recovery_data");
  if (error) return { error: "errors.generic" };
  revalidate();
  redirect("/kunde/erholung?geloescht=1");
}

const nativeDays = z.array(z.object({
  date: z.iso.date(),
  sleep: z.number().int().min(0).max(1080).nullable(),
  restingHr: z.number().int().min(25).max(140).nullable(),
  hrv: z.number().int().min(5).max(300).nullable(),
})).max(31);

/**
 * Werte aus Apple Health, gelesen von der nativen iOS-App (Plugin „Health“) – angemeldet, also ohne Kurzbefehl-Schlüssel.
 * Fehlende Werte eines Tages überschreiben vorhandene nicht. Nur die letzten 30 Tage, keine Zukunft.
 */
export async function importAppleHealthAction(days: unknown): Promise<ActionState> {
  const { clientId, membership } = await requireClient();
  const parsed = nativeDays.safeParse(days);
  if (!parsed.success) return { error: "errors.validation" };
  const today = new Date();
  const max = new Date(today.getTime() + 86_400_000).toISOString().slice(0, 10);
  const min = new Date(today.getTime() - 31 * 86_400_000).toISOString().slice(0, 10);
  const list = parsed.data.filter((d) => d.date >= min && d.date <= max && (d.sleep != null || d.restingHr != null || d.hrv != null));
  if (!list.length) return { ok: true, message: "recovery.native.nothing", data: { count: "0" } };
  const supabase = await createClient();
  const { data: existing, error: readError } = await supabase.from("recovery_logs")
    .select("log_date, sleep_minutes, resting_hr, hrv_ms").eq("client_id", clientId).in("log_date", list.map((d) => d.date));
  if (readError) return { error: mapError(readError.message) };
  const prev = new Map((existing ?? []).map((r) => [r.log_date, r]));
  const rows = list.map((d) => {
    const p = prev.get(d.date);
    return {
      organization_id: membership.organizationId, client_id: clientId, log_date: d.date, source: "apple_health",
      sleep_minutes: d.sleep ?? p?.sleep_minutes ?? null, resting_hr: d.restingHr ?? p?.resting_hr ?? null, hrv_ms: d.hrv ?? p?.hrv_ms ?? null,
    };
  });
  const { error } = await supabase.from("recovery_logs").upsert(rows, { onConflict: "client_id,log_date" });
  if (error) return { error: mapError(error.message) };
  revalidate();
  return { ok: true, message: "recovery.native.synced", data: { count: String(rows.length) } };
}
