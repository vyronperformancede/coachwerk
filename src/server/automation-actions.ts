"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { requireFeature } from "@/server/billing";
import { CONFIG_FIELD, parseFlow, TRIGGERS, type Trigger } from "@/lib/automations";
import type { ActionState } from "@/lib/action-state";

async function manage() {
  await requireFeature("automations");
  return requirePermission("automations.manage");
}

function mapError(message?: string) {
  const m = message ?? "";
  if (m.includes("plan_feature_custom_automations")) return "automations.errors.customLocked";
  if (m.includes("plan_feature_automations")) return "automations.errors.locked";
  if (m.includes("invalid_condition")) return "automationFlow.errors.condition";
  if (m.includes("invalid_")) return "automations.errors.invalid";
  return "errors.generic";
}

function configFor(trigger: Trigger, raw: FormDataEntryValue | null): Record<string, number> | null {
  const f = CONFIG_FIELD[trigger];
  if (!f) return {};
  const n = Number(raw);
  if (!Number.isInteger(n) || n < f.min || n > f.max) return null;
  return { [f.key]: n };
}

export async function saveAutomationAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await manage();
  const id = z.union([z.literal(""), z.string().uuid()]).safeParse(form.get("id") ?? "");
  const name = z.string().trim().min(1).max(120).safeParse(form.get("name"));
  if (!id.success || !name.success) return { error: "automations.errors.invalid" };
  const supabase = await createClient();
  let trigger: Trigger;
  if (id.data) {
    const { data } = await supabase.from("automations").select("trigger").eq("id", id.data).maybeSingle();
    if (!data) return { error: "errors.forbidden" };
    trigger = data.trigger;
  } else {
    const t = z.enum(TRIGGERS).safeParse(form.get("trigger"));
    if (!t.success) return { error: "automations.errors.invalid" };
    trigger = t.data;
  }
  const config = configFor(trigger, form.get("config"));
  const flow = parseFlow(String(form.get("steps_json") ?? ""), String(form.get("conditions_json") ?? "[]"));
  if (!config || !flow) return { error: "automations.errors.invalid" };
  const values = { name: name.data, config, actions: flow.steps as unknown as never, conditions: flow.conditions as unknown as never, enabled: form.get("enabled") === "on" };
  if (id.data) {
    const { data, error } = await supabase.from("automations").update(values).eq("id", id.data).select("id");
    if (error || !data?.length) return { error: error ? mapError(error.message) : "errors.forbidden" };
  } else {
    const newId = crypto.randomUUID();
    const { error } = await supabase.from("automations").insert({ ...values, id: newId, organization_id: membership.organizationId, trigger });
    if (error) return { error: mapError(error.message) };
    revalidatePath("/app/automatisierungen");
    redirect(`/app/automatisierungen/${newId}?gespeichert=1`);
  }
  revalidatePath("/app/automatisierungen");
  return { ok: true, message: "automations.saved" };
}

export async function toggleAutomationAction(id: string, enabled: boolean) {
  await manage();
  if (!z.string().uuid().safeParse(id).success) return { ok: false as const, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("automations").update({ enabled }).eq("id", id);
  if (error) return { ok: false as const, error: mapError(error.message) };
  revalidatePath("/app/automatisierungen");
  return { ok: true as const };
}

export async function deleteAutomationAction(id: string) {
  await manage();
  if (!z.string().uuid().safeParse(id).success) return;
  const supabase = await createClient();
  await supabase.from("automations").delete().eq("id", id);
  revalidatePath("/app/automatisierungen");
  redirect("/app/automatisierungen");
}

export async function saveQuietHoursAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await manage();
  const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
  const parsed = z.object({ start: time, end: time }).safeParse({ start: form.get("start"), end: form.get("end") });
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("automation_settings")
    .update({ quiet_hours_enabled: form.get("enabled") === "on", quiet_start: parsed.data.start, quiet_end: parsed.data.end })
    .eq("organization_id", membership.organizationId).select("organization_id");
  if (error || !data?.length) return { error: "errors.generic" };
  revalidatePath("/app/automatisierungen");
  return { ok: true, message: "common.savedSuccess" };
}
