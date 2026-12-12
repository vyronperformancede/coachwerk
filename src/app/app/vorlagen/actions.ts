"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { loadEntitlements } from "@/server/billing";
import { importBaseFood } from "@/server/base-foods";
import { getLocale } from "@/i18n/server";
import { findTemplate } from "@/content/templates";
import { nutritionCodes, toNutritionStructure, toProgramStructure, trainingSlugs } from "@/lib/templates/build";
import { programStructureSchema } from "@/lib/validation/training";
import { nutritionStructureSchema } from "@/lib/validation/nutrition";
import type { ActionState } from "@/lib/action-state";
import type { Json } from "@/lib/supabase/database.types";

const FAILED = "templateLibrary.errors.failed";

/**
 * Übernimmt eine Vorlage der Bibliothek als eigene Vorlage der Organisation (Trainings- oder Ernährungsplan).
 * Die erste Version wird direkt veröffentlicht, damit der Plan sofort zugewiesen werden kann.
 * Rechte: training.manage bzw. nutrition.manage, Tariffunktion „templates“ (+ „nutrition“); RLS/RPCs prüfen erneut.
 */
export async function importLibraryTemplateAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const slug = z.string().regex(/^[a-z0-9-]{3,80}$/).safeParse(form.get("slug"));
  const tpl = slug.success ? findTemplate(slug.data) : undefined;
  if (!tpl) return { error: "errors.validation" };

  const { user, membership, permissions } = await requireStaff();
  const org = membership.organizationId;
  const ent = await loadEntitlements(org);
  const needed = tpl.kind === "nutrition" ? ["templates", "nutrition"] : ["templates"];
  if (!needed.every((f) => ent?.features.includes(f))) return { error: "templateLibrary.errors.plan" };
  if (!permissions.has(tpl.kind === "nutrition" ? "nutrition.manage" : "training.manage")) return { error: "errors.forbidden" };

  const locale = await getLocale();
  const supabase = await createClient();
  const name = tpl.name[locale].slice(0, 120);
  const description = tpl.description[locale];

  if (tpl.kind === "training") {
    const slugs = trainingSlugs(tpl);
    const { data: rows } = await supabase.from("exercises").select("id, slug").is("organization_id", null).in("slug", slugs);
    const ids = new Map((rows ?? []).filter((x) => x.slug).map((x) => [x.slug as string, x.id]));
    if (ids.size !== slugs.length) return { error: FAILED };
    const structure = programStructureSchema.safeParse(toProgramStructure(tpl, ids, locale));
    if (!structure.success) return { error: FAILED };

    const { data: programId, error } = await supabase.rpc("create_workout_program", { p_org: org, p_name: name, p_is_template: true, p_description: description });
    if (error || !programId) return { error: FAILED };
    await supabase.from("workout_programs").update({ goal: tpl.goalText[locale].slice(0, 200) }).eq("id", programId);
    const { data: ver } = await supabase.from("workout_program_versions").select("id").eq("program_id", programId).eq("status", "draft").single();
    if (!ver) return { error: FAILED };
    const { error: saveErr } = await supabase.rpc("save_program_structure", { p_version: ver.id, p_structure: structure.data as unknown as Json });
    if (saveErr) return { error: FAILED };
    const { error: pubErr } = await supabase.rpc("publish_program_version", { p_version: ver.id });
    if (pubErr) return { error: FAILED };
    revalidatePath("/app/training");
    redirect(`/app/training/${programId}?vorlage=1`);
  }

  // Ernährung: Lebensmittel aus der Grunddatenbank in die Organisation übernehmen (vorhandene werden wiederverwendet)
  const codes = nutritionCodes(tpl);
  const { data: base } = await supabase.from("base_foods").select("id, source_code").in("source_code", codes);
  if ((base ?? []).length !== codes.length) return { error: FAILED };
  const foodIds = new Map<string, string>();
  for (const b of base ?? []) {
    const id = await importBaseFood(b.id, { organizationId: org, ownerClientId: null, userId: user.id, locale });
    if (!id) return { error: FAILED };
    foodIds.set(b.source_code, id);
  }
  const structure = nutritionStructureSchema.safeParse(toNutritionStructure(tpl, foodIds, locale));
  if (!structure.success) return { error: FAILED };

  const { data: planId, error } = await supabase.rpc("create_nutrition_plan", { p_org: org, p_name: name, p_is_template: true, p_description: description });
  if (error || !planId) return { error: FAILED };
  const { data: ver } = await supabase.from("nutrition_plan_versions").select("id").eq("plan_id", planId).eq("status", "draft").single();
  if (!ver) return { error: FAILED };
  const { error: saveErr } = await supabase.rpc("save_nutrition_structure", { p_version: ver.id, p_structure: structure.data as unknown as Json });
  if (saveErr) return { error: FAILED };
  const { error: pubErr } = await supabase.rpc("publish_nutrition_version", { p_version: ver.id });
  if (pubErr) return { error: FAILED };
  revalidatePath("/app/ernaehrung");
  redirect(`/app/ernaehrung/${planId}?vorlage=1`);
}
