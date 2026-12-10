"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getProfile, requireUser } from "@/server/auth";
import { deleteOwnFile } from "@/server/files";
import type { ActionState } from "@/lib/action-state";
import { BUILTIN_METRICS, fromDisplay, type UnitSystem } from "@/lib/progress/series";

const uuid = z.string().uuid();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const metricKey = z.string().regex(/^[a-z0-9_]{1,40}$/);
const num = z.coerce.number().finite().min(0).max(999999);

function revalidate(clientId: string) {
  revalidatePath(`/app/kunden/${clientId}/fortschritt`);
  revalidatePath("/kunde/fortschritt");
}

/** Kundenakte laden – RLS stellt sicher, dass nur sichtbare Kunden gefunden werden. */
async function clientOrg(clientId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("clients").select("id, organization_id").eq("id", clientId).maybeSingle();
  return { supabase, client: data };
}

async function unitSystem(): Promise<UnitSystem> {
  const p = await getProfile();
  return (p?.unit_system as UnitSystem) ?? "metric";
}

export async function addMeasurementAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const parsed = z.object({ clientId: uuid, metric: metricKey, date: isoDate, value: num, note: z.string().trim().max(80) })
    .safeParse({ clientId: form.get("clientId"), metric: form.get("metric"), date: form.get("date"), value: form.get("value"), note: form.get("note") ?? "" });
  if (!parsed.success) return { error: "errors.validation", fieldErrors: { value: "errors.validation" } };
  const p = parsed.data;
  const def = BUILTIN_METRICS.find((m) => m.key === p.metric);
  if (def && !def.manual) return { error: "errors.validation" };
  if (p.metric === "body_fat" && (!p.note || p.value > 100)) return { error: "errors.validation", fieldErrors: { note: "progress.sourceNoteHint" } };
  const { supabase, client } = await clientOrg(p.clientId);
  if (!client) return { error: "errors.forbidden" };
  const value = def ? fromDisplay(p.value, def.unit, await unitSystem()) : p.value;
  const { error } = await supabase.from("body_measurements").insert({
    id: randomUUID(), organization_id: client.organization_id, client_id: client.id, metric_key: p.metric, measured_on: p.date,
    value: Math.round(value * 1000) / 1000, source: "manual", source_note: p.note || null, created_by: user.id,
  });
  if (error) return { error: "errors.forbidden" };
  revalidate(client.id);
  return { ok: true, message: "progress.added" };
}

export async function deleteMeasurementAction(form: FormData) {
  await requireUser();
  const id = uuid.parse(form.get("id"));
  const clientId = uuid.parse(form.get("clientId"));
  const supabase = await createClient();
  await supabase.from("body_measurements").delete().eq("id", id);
  revalidate(clientId);
}

export async function saveGoalAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const parsed = z.object({
    clientId: uuid, metric: metricKey, start: z.union([z.literal(""), num]), target: num,
    start_date: isoDate, target_date: z.union([z.literal(""), isoDate]), note: z.string().trim().max(500),
  }).safeParse({
    clientId: form.get("clientId"), metric: form.get("metric"), start: form.get("start") ?? "", target: form.get("target"),
    start_date: form.get("start_date"), target_date: form.get("target_date") ?? "", note: form.get("note") ?? "",
  });
  if (!parsed.success) return { error: "errors.validation" };
  const p = parsed.data;
  if (p.target_date && p.target_date <= p.start_date) return { error: "errors.validation", fieldErrors: { target_date: "errors.validation" } };
  const { supabase, client } = await clientOrg(p.clientId);
  if (!client) return { error: "errors.forbidden" };
  const def = BUILTIN_METRICS.find((m) => m.key === p.metric);
  const sys = await unitSystem();
  const conv = (v: number) => Math.round((def ? fromDisplay(v, def.unit, sys) : v) * 1000) / 1000;
  const { error } = await supabase.from("goals").insert({
    organization_id: client.organization_id, client_id: client.id, metric_key: p.metric,
    start_value: p.start === "" ? null : conv(p.start), target_value: conv(p.target),
    start_date: p.start_date, target_date: p.target_date || null, note: p.note || null, created_by: user.id,
  });
  if (error) return { error: "errors.forbidden" };
  revalidate(client.id);
  return { ok: true, message: "progress.goals.saved" };
}

export async function setGoalStatusAction(form: FormData) {
  await requireUser();
  const id = uuid.parse(form.get("id"));
  const clientId = uuid.parse(form.get("clientId"));
  const status = z.enum(["active", "achieved", "cancelled"]).parse(form.get("status"));
  const supabase = await createClient();
  await supabase.from("goals").update({ status }).eq("id", id);
  revalidate(clientId);
}

/** Fortschrittsbild nach Upload über /api/files/upload (Zweck progress_photo) verknüpfen. */
export async function addProgressPhotoAction(input: { fileId: string; view: string; label: string; takenOn: string }): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  const parsed = z.object({ fileId: uuid, view: z.enum(["front", "side", "back", "custom"]), label: z.string().trim().max(40), takenOn: isoDate }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { data: file } = await supabase.from("files").select("client_id, organization_id").eq("id", parsed.data.fileId).maybeSingle();
  if (!file?.client_id) return { ok: false, error: "errors.forbidden" };
  const { error } = await supabase.from("progress_photos").insert({
    organization_id: file.organization_id, client_id: file.client_id, file_id: parsed.data.fileId, view: parsed.data.view,
    custom_label: parsed.data.view === "custom" ? parsed.data.label || null : null, taken_on: parsed.data.takenOn, created_by: user.id,
  });
  if (error) return { ok: false, error: "errors.forbidden" };
  revalidate(file.client_id);
  return { ok: true };
}

export async function setPhotoConsentAction(form: FormData) {
  await requireUser();
  const id = uuid.parse(form.get("id"));
  const clientId = uuid.parse(form.get("clientId"));
  const grant = form.get("grant") === "1";
  const supabase = await createClient();
  await supabase.from("progress_photos").update({ publication_consent_at: grant ? new Date().toISOString() : null }).eq("id", id);
  revalidate(clientId);
}

export async function deleteProgressPhotoAction(form: FormData) {
  await requireUser();
  const id = uuid.parse(form.get("id"));
  const clientId = uuid.parse(form.get("clientId"));
  const supabase = await createClient();
  const { data } = await supabase.from("progress_photos").select("file_id").eq("id", id).maybeSingle();
  if (data) await deleteOwnFile(supabase, data.file_id); // Kaskade entfernt den Bildeintrag
  await supabase.from("progress_photos").delete().eq("id", id);
  revalidate(clientId);
}

export async function createMetricDefinitionAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireUser();
  const parsed = z.object({ orgId: uuid, label: z.string().trim().min(1).max(80), unit: z.string().trim().max(12), clientId: uuid })
    .safeParse({ orgId: form.get("orgId"), label: form.get("label"), unit: form.get("unit") ?? "", clientId: form.get("clientId") });
  if (!parsed.success) return { error: "errors.validation" };
  const base = parsed.data.label.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 24) || "wert";
  const supabase = await createClient();
  const { error } = await supabase.from("progress_metric_definitions").insert({
    organization_id: parsed.data.orgId, key: `c_${base}_${randomUUID().slice(0, 4)}`, label: parsed.data.label, unit: parsed.data.unit || null,
  });
  if (error) return { error: "errors.forbidden" };
  revalidate(parsed.data.clientId);
  return { ok: true, message: "common.savedSuccess" };
}
