"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { APNS_PLACEHOLDER_KEYS, APNS_TOKEN_PATTERN, apnsEndpoint } from "@/lib/push/native";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/server/auth";
import type { ActionState } from "@/lib/action-state";

export async function markAllNotificationsReadAction() {
  await requireUser();
  const supabase = await createClient();
  await supabase.rpc("mark_all_notifications_read");
  revalidatePath("/", "layout");
}

/** Als gelesen markieren und zum Ziel weiterleiten (nur relative Pfade aus der DB). */
export async function openNotificationAction(form: FormData) {
  await requireUser();
  const id = z.string().uuid().safeParse(form.get("id"));
  if (!id.success) return;
  const supabase = await createClient();
  const { data } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id.data).is("read_at", null).select("link");
  const { data: n } = data?.length ? { data: data[0] } : await supabase.from("notifications").select("link").eq("id", id.data).maybeSingle();
  revalidatePath("/", "layout");
  if (n?.link && n.link.startsWith("/") && !n.link.startsWith("//")) redirect(n.link);
}

// ---------------------------------------------------------------------
// Benachrichtigungseinstellungen und Push-Abonnements (Phase 27)
// ---------------------------------------------------------------------
const CATEGORIES = ["checkin", "appointment", "training", "contract", "payment", "client", "task", "message", "system"] as const;
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export async function saveNotificationPreferencesAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const parsed = z.object({
    quiet_enabled: z.boolean(), quiet_start: time, quiet_end: time, timezone: z.string().min(1).max(64),
  }).safeParse({ quiet_enabled: form.get("quiet_enabled") === "on", quiet_start: form.get("quiet_start"), quiet_end: form.get("quiet_end"), timezone: form.get("timezone") });
  if (!parsed.success) return { error: "errors.validation" };
  const channels = Object.fromEntries(CATEGORIES.map((c) => [c, { email: form.get(`email_${c}`) === "on", push: form.get(`push_${c}`) === "on" }]));
  const supabase = await createClient();
  const { error } = await supabase.from("notification_preferences").upsert({ user_id: user.id, channels, ...parsed.data });
  if (error) return { error: error.message.includes("invalid_timezone") ? "notifications.prefs.invalidTimezone" : "errors.generic" };
  return { ok: true, message: "notifications.prefs.saved" };
}

const subscriptionSchema = z.object({
  endpoint: z.url().startsWith("https://").max(1000),
  keys: z.object({ p256dh: z.string().min(20).max(200), auth: z.string().min(8).max(100) }),
});

export async function registerPushSubscriptionAction(input: unknown, label: string): Promise<ActionState> {
  await requireUser();
  const parsed = subscriptionSchema.safeParse(input);
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("register_push_subscription", {
    p_endpoint: parsed.data.endpoint, p_p256dh: parsed.data.keys.p256dh, p_auth: parsed.data.keys.auth, p_label: label.slice(0, 80),
  });
  if (error) return { error: error.message.includes("too_many_devices") ? "push.tooManyDevices" : "errors.generic" };
  return { ok: true };
}

export async function removePushSubscriptionAction(endpoint: string): Promise<ActionState> {
  await requireUser();
  const parsed = z.url().max(1000).safeParse(endpoint);
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  await supabase.from("push_subscriptions").delete().eq("endpoint", parsed.data);
  return { ok: true };
}

/** iOS-App: APNs-Gerätetoken registrieren (gespeichert wie ein Web-Push-Abo, siehe src/lib/push/native.ts). */
export async function registerNativePushAction(token: string, label: string): Promise<ActionState> {
  await requireUser();
  const parsed = z.string().trim().toLowerCase().regex(APNS_TOKEN_PATTERN).safeParse(token);
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("register_push_subscription", {
    p_endpoint: apnsEndpoint(parsed.data), p_p256dh: APNS_PLACEHOLDER_KEYS.p256dh, p_auth: APNS_PLACEHOLDER_KEYS.auth, p_label: label.slice(0, 80),
  });
  if (error) return { error: error.message.includes("too_many_devices") ? "push.tooManyDevices" : "errors.generic" };
  return { ok: true };
}

export async function removeNativePushAction(token: string): Promise<ActionState> {
  await requireUser();
  const parsed = z.string().trim().toLowerCase().regex(APNS_TOKEN_PATTERN).safeParse(token);
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  await supabase.from("push_subscriptions").delete().eq("endpoint", apnsEndpoint(parsed.data));
  return { ok: true };
}
