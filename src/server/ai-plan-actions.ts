"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { demoBlocked } from "@/server/demo";
import { generatePlanDraft } from "@/server/ai";
import { aiPlanStatus, loadPlanCatalog, loadPlanClientData } from "@/server/ai-plan";
import { importBaseFood } from "@/server/base-foods";
import { getT } from "@/i18n/server";
import { rateLimit } from "@/lib/rate-limit";
import { isProhibitedRequest, pseudonymize } from "@/lib/ai/guard";
import { isoDateInTz } from "@/lib/training-schedule";
import { exerciseName } from "@/lib/exercise-name";
import {
  normalizePlanOutput, planDraftSchema, planOptionsSchema, planSystemPrompt, planUserText,
  toNutritionStructureFromDraft, toProgramStructureFromDraft, type Per100, type PlanDraft,
} from "@/lib/ai/plan-prompt";
import { programStructureSchema } from "@/lib/validation/training";
import { nutritionStructureSchema } from "@/lib/validation/nutrition";
import type { ActionState } from "@/lib/action-state";
import type { Json } from "@/lib/supabase/database.types";

export interface PlanFoodInfo extends Per100 { name: string; unit: string }
export interface PlanDraftResult {
  ok: true;
  draft: PlanDraft;
  exercises: Record<string, string>;
  foods: Record<string, PlanFoodInfo>;
  dropped: { exercises: number; foods: number };
  restrictionsWithheld: boolean;
}

const uuid = z.string().uuid();
const STATE_ERRORS = { off: "aiPlan.errors.unavailable", trial: "aiPlan.errors.unavailable", org_disabled: "aiPlan.errors.orgDisabled", not_linked: "aiPlan.errors.notLinked", no_consent: "aiPlan.errors.noConsent" } as const;

async function staffForClient(clientId: string) {
  const ctx = await requireStaff();
  const canTraining = ctx.permissions.has("training.manage");
  const canNutrition = ctx.permissions.has("nutrition.manage");
  if (!uuid.safeParse(clientId).success || (!canTraining && !canNutrition)) return null;
  return { ...ctx, canTraining, canNutrition };
}

function foodName(f: { name_de: string; name_en: string | null; name_tr: string | null }, locale: string) {
  return (locale === "en" ? f.name_en : locale === "tr" ? (f.name_tr ?? f.name_en) : null) ?? f.name_de;
}

/**
 * Entwurf erstellen. Es wird nichts gespeichert: Der Entwurf lebt nur im Browser, bis der Coach ihn übernimmt.
 * Übertragen werden nur Anamnese-Angaben, Alter, Gewicht und Größe (pseudonymisiert), nie Namen oder Kontaktdaten.
 */
export async function generateAiPlanAction(clientId: string, input: unknown): Promise<PlanDraftResult | { ok: false; error: string }> {
  const demo = await demoBlocked();
  if (demo) return demo;
  const ctx = await staffForClient(clientId);
  if (!ctx) return { ok: false, error: "errors.forbidden" };
  const opts = planOptionsSchema.safeParse(input);
  if (!opts.success) return { ok: false, error: "errors.validation" };
  if ((opts.data.mode !== "nutrition" && !ctx.canTraining) || (opts.data.mode !== "training" && !ctx.canNutrition)) return { ok: false, error: "errors.forbidden" };
  if (opts.data.note && isProhibitedRequest(opts.data.note)) return { ok: false, error: "aiPlan.errors.prohibited" };

  const state = await aiPlanStatus(clientId);
  if (state !== "ready") return { ok: false, error: STATE_ERRORS[state] };
  const loaded = await loadPlanClientData(clientId, isoDateInTz(new Date()));
  if (!loaded) return { ok: false, error: "errors.forbidden" };
  if (!loaded.hasAnamnesis && !loaded.data.goals) return { ok: false, error: "aiPlan.errors.noAnamnesis" };
  if (!rateLimit(`ai-plan:${ctx.user.id}`, 5, 10 * 60_000)) return { ok: false, error: "errors.rateLimited" };

  const { locale } = await getT();
  const catalog = await loadPlanCatalog();
  if (!catalog.exercises.length || !catalog.foods.length) return { ok: false, error: "aiPlan.errors.provider" };

  // Pseudonymisieren (Namen aus Freitexten, E-Mail, Telefon, Links)
  let pseudo = pseudonymize(planUserText(opts.data, loaded.data), loaded.names);
  for (const c of loaded.contacts) pseudo = { ...pseudo, text: pseudo.text.split(c).join("[KONTAKT]") };

  // Kontingent atomar verbrauchen (prüft Schalter, Tarif, Testzeitraum, Aktivierung und Einwilligung erneut)
  const { data: consumed, error: consumeError } = await createServiceClient().rpc("ai_plan_draft_consume", { p_client: clientId });
  if (consumeError) return { ok: false, error: "errors.generic" };
  if (consumed === "quota") return { ok: false, error: "aiPlan.errors.quota" };
  if (consumed === "no_consent") return { ok: false, error: "aiPlan.errors.noConsent" };
  if (consumed === "org_disabled") return { ok: false, error: "aiPlan.errors.orgDisabled" };
  if (consumed !== "ok") return { ok: false, error: "aiPlan.errors.unavailable" };

  const res = await generatePlanDraft(planSystemPrompt(locale, catalog.exercises, catalog.foods), pseudo.text, opts.data.mode);
  if (!res.ok) return { ok: false, error: res.error === "refused" ? "aiPlan.errors.refused" : res.error === "invalid_output" ? "aiPlan.errors.invalid" : "aiPlan.errors.provider" };

  const exMap = new Map(catalog.exercises.map((e) => [e.slug, e]));
  const foodMap = new Map(catalog.foods.map((f) => [f.code, f]));
  const { draft, dropped } = normalizePlanOutput(res.data, opts.data, exMap, foodMap);
  if (!draft.training && !draft.nutrition) return { ok: false, error: "aiPlan.errors.invalid" };

  const exercises: Record<string, string> = {};
  for (const w of draft.training?.weeks ?? []) for (const d of w.days) for (const e of d.exercises) {
    const ex = exMap.get(e.slug);
    if (ex) exercises[e.slug] = exerciseName(ex, locale);
  }
  const foods: Record<string, PlanFoodInfo> = {};
  for (const d of draft.nutrition?.days ?? []) for (const m of d.meals) for (const it of m.items) {
    const f = foodMap.get(it.code);
    if (f) foods[it.code] = { name: foodName(f, locale), unit: f.unit, kcal: f.kcal, protein_g: f.protein_g, carbs_g: f.carbs_g, fat_g: f.fat_g, fiber_g: f.fiber_g };
  }
  return { ok: true, draft, exercises, foods, dropped, restrictionsWithheld: loaded.data.restrictionsWithheld };
}

const saveSchema = z.object({
  draft: planDraftSchema,
  training: z.boolean(),
  nutrition: z.boolean(),
  trainingName: z.string().trim().min(1).max(120).optional(),
  nutritionName: z.string().trim().min(1).max(120).optional(),
});

/**
 * Geprüften Entwurf übernehmen: legt einen individuellen Trainingsplan und/oder Ernährungsplan für den Kunden als
 * unveröffentlichten Entwurf an. Veröffentlichen und Zuweisen macht der Coach im Editor.
 */
export async function saveAiPlanAction(clientId: string, input: unknown): Promise<{ ok: true; trainingId: string | null; nutritionId: string | null } | { ok: false; error: string }> {
  const demo = await demoBlocked();
  if (demo) return demo;
  const ctx = await staffForClient(clientId);
  if (!ctx) return { ok: false, error: "errors.forbidden" };
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "errors.validation" };
  const { draft } = parsed.data;
  const wantTraining = parsed.data.training && Boolean(draft.training);
  const wantNutrition = parsed.data.nutrition && Boolean(draft.nutrition);
  if (!wantTraining && !wantNutrition) return { ok: false, error: "aiPlan.errors.nothingSelected" };
  if ((wantTraining && !ctx.canTraining) || (wantNutrition && !ctx.canNutrition)) return { ok: false, error: "errors.forbidden" };

  const supabase = await createClient();
  const org = ctx.membership.organizationId;
  const { data: client } = await supabase.from("clients").select("id, organization_id").eq("id", clientId).maybeSingle();
  if (!client || client.organization_id !== org) return { ok: false, error: "errors.forbidden" };
  const { locale } = await getT();
  let trainingId: string | null = null;
  let nutritionId: string | null = null;

  if (wantTraining && draft.training) {
    const t = draft.training;
    const slugs = [...new Set(t.weeks.flatMap((w) => w.days.flatMap((d) => d.exercises.map((e) => e.slug))))];
    const { data: rows } = await supabase.from("exercises").select("id, slug").is("organization_id", null).in("slug", slugs);
    const ids = new Map((rows ?? []).filter((x) => x.slug).map((x) => [x.slug as string, x.id]));
    if (ids.size !== slugs.length) return { ok: false, error: "aiPlan.errors.saveFailed" };
    const structure = programStructureSchema.safeParse(toProgramStructureFromDraft(t, ids));
    if (!structure.success) return { ok: false, error: "aiPlan.errors.saveFailed" };
    const name = (parsed.data.trainingName ?? t.name).slice(0, 120);
    const { data: programId, error } = await supabase.rpc("create_workout_program", { p_org: org, p_name: name, p_is_template: false, p_description: t.description ?? undefined });
    if (error || !programId) return { ok: false, error: "aiPlan.errors.saveFailed" };
    await supabase.from("workout_programs").update({ client_id: clientId, goal: t.goal }).eq("id", programId);
    const { data: ver } = await supabase.from("workout_program_versions").select("id").eq("program_id", programId).eq("status", "draft").single();
    if (!ver) return { ok: false, error: "aiPlan.errors.saveFailed" };
    const { error: saveErr } = await supabase.rpc("save_program_structure", { p_version: ver.id, p_structure: structure.data as unknown as Json });
    if (saveErr) return { ok: false, error: "aiPlan.errors.saveFailed" };
    trainingId = programId;
  }

  if (wantNutrition && draft.nutrition) {
    const n = draft.nutrition;
    const codes = [...new Set(n.days.flatMap((d) => d.meals.flatMap((m) => m.items.map((x) => x.code))))];
    const { data: base } = await supabase.from("base_foods").select("id, source_code").in("source_code", codes);
    if ((base ?? []).length !== codes.length) return { ok: false, error: "aiPlan.errors.saveFailed" };
    const foodIds = new Map<string, string>();
    for (const b of base ?? []) {
      const id = await importBaseFood(b.id, { organizationId: org, ownerClientId: null, userId: ctx.user.id, locale });
      if (!id) return { ok: false, error: "aiPlan.errors.saveFailed" };
      foodIds.set(b.source_code, id);
    }
    const structure = nutritionStructureSchema.safeParse(toNutritionStructureFromDraft(n, foodIds));
    if (!structure.success) return { ok: false, error: "aiPlan.errors.saveFailed" };
    const name = (parsed.data.nutritionName ?? n.name).slice(0, 120);
    const { data: planId, error } = await supabase.rpc("create_nutrition_plan", { p_org: org, p_name: name, p_is_template: false, p_description: n.description ?? undefined });
    if (error || !planId) return { ok: false, error: "aiPlan.errors.saveFailed" };
    await supabase.from("nutrition_plans").update({ client_id: clientId }).eq("id", planId);
    const { data: ver } = await supabase.from("nutrition_plan_versions").select("id").eq("plan_id", planId).eq("status", "draft").single();
    if (!ver) return { ok: false, error: "aiPlan.errors.saveFailed" };
    const { error: saveErr } = await supabase.rpc("save_nutrition_structure", { p_version: ver.id, p_structure: structure.data as unknown as Json });
    if (saveErr) return { ok: false, error: "aiPlan.errors.saveFailed" };
    nutritionId = planId;
  }

  await supabase.rpc("log_event", { p_org: org, p_action: "ai_plan.adopted", p_entity_type: "client", p_entity_id: clientId, p_metadata: { training: Boolean(trainingId), nutrition: Boolean(nutritionId) } });
  revalidatePath(`/app/kunden/${clientId}`);
  if (trainingId) revalidatePath("/app/training");
  if (nutritionId) revalidatePath("/app/ernaehrung");
  return { ok: true, trainingId, nutritionId };
}

/** Aktivierung durch Inhaber/Admin (Bestätigung der Datenschutzhinweise). */
export async function setOrgAiPlanAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership, user, permissions } = await requireStaff();
  if (!permissions.has("organization.manage")) return { error: "errors.forbidden" };
  const parsed = z.object({ enabled: z.enum(["0", "1"]), accept: z.literal("on").optional(), clientId: z.string().uuid().optional() }).safeParse({
    enabled: form.get("enabled"), accept: form.get("accept") ?? undefined, clientId: form.get("clientId") || undefined,
  });
  if (!parsed.success) return { error: "errors.validation" };
  const enabled = parsed.data.enabled === "1";
  if (enabled && parsed.data.accept !== "on") return { error: "ai.settings.acceptRequired" };
  const supabase = await createClient();
  const { data: existing } = await supabase.from("organization_ai_settings").select("organization_id").eq("organization_id", membership.organizationId).maybeSingle();
  const row = { plan_draft_enabled: enabled, changed_by: user.id, changed_at: new Date().toISOString() };
  const { error } = existing
    ? await supabase.from("organization_ai_settings").update(row).eq("organization_id", membership.organizationId)
    : await supabase.from("organization_ai_settings").insert({ organization_id: membership.organizationId, ...row });
  if (error) return { error: "errors.generic" };
  revalidatePath("/app/einstellungen");
  if (parsed.data.clientId) revalidatePath(`/app/kunden/${parsed.data.clientId}/ki-plan`);
  return { ok: true };
}

/** Einwilligung des Kunden (Anamnese enthält Gesundheitsdaten). Widerruf über die Einwilligungsliste. */
export async function grantAiPlanConsentAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "errors.forbidden" };
  if (form.get("accept") !== "on") return { error: "ai.consent.acceptRequired" };
  const { data: doc } = await supabase.from("consent_documents").select("id").is("organization_id", null).eq("kind", "ai_plan_draft")
    .not("published_at", "is", null).order("version", { ascending: false }).limit(1).maybeSingle();
  if (!doc) return { error: "errors.generic" };
  const { error } = await supabase.from("consent_records").insert({ user_id: user.id, organization_id: null, consent_document_id: doc.id, granted: true, source: "web" });
  if (error) return { error: "errors.generic" };
  revalidatePath("/kunde/einstellungen");
  revalidatePath("/kunde/anamnese");
  return { ok: true };
}
