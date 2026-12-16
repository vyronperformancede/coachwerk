"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { storeClientFile } from "@/server/files";
import { lines } from "@/lib/site";
import type { ActionState } from "@/lib/action-state";

const uuid = z.string().uuid();
const dateIso = z.iso.date();
const optNum = z.string().trim().transform((v, ctx) => {
  if (!v) return null;
  const n = Number(v.replace(",", "."));
  if (!Number.isFinite(n) || Math.abs(n) > 1e9) { ctx.addIssue({ code: "custom" }); return z.NEVER; }
  return n;
});
const optText = (max: number) => z.string().trim().max(max).transform((v) => v || null);

function mapError(m?: string) {
  if (!m) return "errors.generic";
  if (m.includes("row-level security") || m.includes("cycle_not_enabled")) return "health.errors.moduleOff";
  if (m.includes("duplicate key")) return "health.errors.duplicateDay";
  return "errors.generic";
}

/** Freigaben je Modul vollständig setzen (nur der Kunde selbst; nur zugewiesene Teammitglieder). */
export async function saveHealthSharesAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { clientId, membership } = await requireClient();
  const mod = z.enum(["lab", "cycle", "recovery"]).safeParse(form.get("module"));
  const members = z.array(uuid).max(50).safeParse(form.getAll("members"));
  if (!mod.success || !members.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { data: candidates } = await supabase.rpc("health_share_candidates", { p_client: clientId });
  const allowed = new Set((candidates ?? []).map((c: { member_id: string }) => c.member_id));
  if (members.data.some((m) => !allowed.has(m))) return { error: "errors.forbidden" };
  await supabase.from("health_shares").delete().eq("client_id", clientId).eq("module", mod.data);
  if (members.data.length) {
    const { error } = await supabase.from("health_shares").insert(members.data.map((m) => ({ organization_id: membership.organizationId, client_id: clientId, member_id: m, module: mod.data })));
    if (error) return { error: mapError(error.message) };
  }
  revalidatePath(mod.data === "lab" ? "/kunde/laborwerte" : mod.data === "cycle" ? "/kunde/zyklus" : "/kunde/erholung");
  return { ok: true, message: members.data.length ? "health.sharesSaved" : "health.sharesRevoked" };
}

// --- Laborwerte ----------------------------------------------------------------

export async function saveLabResultAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { user, clientId, membership } = await requireClient();
  const parsed = z.object({
    measured_on: dateIso, marker: z.string().trim().min(1).max(80), value: optNum, value_text: optText(80), unit: optText(20),
    ref_low: optNum, ref_high: optNum, ref_text: optText(80), lab_name: optText(120), notes: optText(1000),
  }).safeParse(Object.fromEntries([...form.entries()].filter(([k]) => k !== "file")));
  if (!parsed.success) return { error: "errors.validation" };
  const v = parsed.data;
  if (v.value == null && !v.value_text) return { error: "health.errors.valueMissing" };
  if (v.ref_low != null && v.ref_high != null && v.ref_low > v.ref_high) return { error: "health.errors.range" };
  const supabase = await createClient();
  let fileId: string | null = null;
  const file = form.get("file");
  if (file instanceof File && file.size > 0) {
    const stored = await storeClientFile({ supabase, file, organizationId: membership.organizationId, clientId, userId: user.id, purpose: "lab_report", allow: ["pdf", "image"] });
    if (!stored.ok) return { error: stored.error };
    fileId = stored.id;
  }
  const { error } = await supabase.from("lab_results").insert({ ...v, organization_id: membership.organizationId, client_id: clientId, file_id: fileId, source: fileId ? "lab_report" : "manual" });
  if (error) return { error: mapError(error.message) };
  revalidatePath("/kunde/laborwerte");
  return { ok: true, message: "health.saved" };
}

export async function deleteLabResultAction(form: FormData) {
  const { clientId } = await requireClient();
  const supabase = await createClient();
  await supabase.from("lab_results").delete().eq("id", uuid.parse(form.get("id"))).eq("client_id", clientId);
  revalidatePath("/kunde/laborwerte");
}

// --- Zyklus ----------------------------------------------------------------------

export async function enableCycleAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { clientId, membership } = await requireClient();
  if (form.get("consent") !== "on") return { error: "health.errors.consent" };
  const supabase = await createClient();
  const { error } = await supabase.from("cycle_settings").insert({ client_id: clientId, organization_id: membership.organizationId });
  if (error && !error.message.includes("duplicate key")) return { error: mapError(error.message) };
  revalidatePath("/kunde/zyklus");
  return { ok: true, message: "health.cycleEnabled" };
}

export async function saveCycleEntryAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { clientId, membership } = await requireClient();
  const parsed = z.object({
    entry_date: dateIso, flow: z.union([z.literal(""), z.enum(["none", "spotting", "light", "medium", "heavy"])]).transform((x) => x || null),
    symptoms: z.string().max(800).default(""), wellbeing: z.union([z.literal(""), z.coerce.number().int().min(1).max(5)]).transform((x) => (x === "" ? null : x)),
    notes: optText(1000),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const symptoms = lines(parsed.data.symptoms.replace(/,/g, "\n"), 15, 40).filter((s) => !/[<>]/.test(s));
  const supabase = await createClient();
  const row = { entry_date: parsed.data.entry_date, flow: parsed.data.flow, wellbeing: parsed.data.wellbeing, notes: parsed.data.notes, symptoms };
  const { data: existing } = await supabase.from("cycle_entries").select("id").eq("client_id", clientId).eq("entry_date", row.entry_date).maybeSingle();
  const { error } = existing
    ? await supabase.from("cycle_entries").update(row).eq("id", existing.id)
    : await supabase.from("cycle_entries").insert({ ...row, organization_id: membership.organizationId, client_id: clientId });
  if (error) return { error: mapError(error.message) };
  revalidatePath("/kunde/zyklus");
  return { ok: true, message: "health.saved" };
}

export async function deleteCycleEntryAction(form: FormData) {
  const { clientId } = await requireClient();
  const supabase = await createClient();
  await supabase.from("cycle_entries").delete().eq("id", uuid.parse(form.get("id"))).eq("client_id", clientId);
  revalidatePath("/kunde/zyklus");
}

export async function deleteCycleDataAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireClient();
  if (form.get("confirm") !== "on") return { error: "health.errors.confirmDelete" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_cycle_data");
  if (error) return { error: "errors.generic" };
  revalidatePath("/kunde/zyklus");
  redirect("/kunde/zyklus?geloescht=1");
}

// --- Zyklusbasiertes Training und Ernährung ------------------------------------------

/**
 * Einstellungen für die Anpassung speichern. Anpassungen (Training/Kalorien) brauchen eine eigene,
 * ausdrückliche Einwilligung; der Zeitpunkt der ersten Einwilligung bleibt erhalten, bis alles abgeschaltet wird.
 */
export async function saveCycleSyncAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { clientId } = await requireClient();
  const parsed = z.object({
    cycle_type: z.enum(["natural", "hormonal", "irregular"]),
    avg_cycle_length: z.coerce.number().int().min(21).max(45),
    period_length: z.coerce.number().int().min(2).max(10),
    last_period_start: z.union([z.literal(""), dateIso]).transform((v) => v || null),
    luteal_kcal: z.coerce.number().int().min(0).max(300),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const today = new Date().toISOString().slice(0, 10);
  if (parsed.data.last_period_start && parsed.data.last_period_start > today) return { error: "errors.validation" };
  const adaptTraining = form.get("adapt_training") === "on";
  const adaptNutrition = form.get("adapt_nutrition") === "on";
  const consent = form.get("sync_consent") === "on";
  const supabase = await createClient();
  const { data: current } = await supabase.from("cycle_settings").select("sync_consent_at").eq("client_id", clientId).maybeSingle();
  if (!current) return { error: "health.errors.moduleOff" };
  const wantsSync = adaptTraining || adaptNutrition;
  if (wantsSync && !consent && !current.sync_consent_at) return { error: "cycleSync.errors.consent" };
  // Abschalten beider Anpassungen widerruft die Einwilligung
  const sync_consent_at = wantsSync ? (current.sync_consent_at ?? new Date().toISOString()) : null;
  const { error } = await supabase.from("cycle_settings").update({
    ...parsed.data, adapt_training: adaptTraining, adapt_nutrition: adaptNutrition, sync_consent_at,
  }).eq("client_id", clientId);
  if (error) return { error: mapError(error.message) };
  for (const p of ["/kunde/zyklus", "/kunde/training", "/kunde/ernaehrung", "/kunde"]) revalidatePath(p);
  return { ok: true, message: "cycleSync.settings.saved" };
}
