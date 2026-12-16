import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { aiStatus } from "@/server/ai";
import { isProhibitedRequest } from "@/lib/ai/guard";
import { ageFrom, EXPERIENCES, type CatalogExercise, type CatalogFood, type PlanClientData } from "@/lib/ai/plan-prompt";

/**
 * Status „KI-Planentwurf“ für einen Kunden aus Sicht des Coaches.
 * - off / trial: Anbieter, Schalter, Tarif fehlen bzw. Testzeitraum (Funktion unsichtbar)
 * - org_disabled: im Tarif, aber von der Organisation noch nicht aktiviert
 * - not_linked: Kunde hat noch kein Konto (kann nicht einwilligen)
 * - no_consent: Einwilligung des Kunden fehlt
 * - ready: Entwurf möglich
 */
export type AiPlanState = "off" | "trial" | "org_disabled" | "not_linked" | "no_consent" | "ready";

export async function aiPlanStatus(clientId: string): Promise<AiPlanState> {
  if (!aiStatus().available) return "off";
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("ai_plan_draft_status", { p_client: clientId });
  if (error || !data) return "off";
  const s = data as { reason: string | null; linked: boolean; consent: boolean };
  if (s.reason === "trial") return "trial";
  if (s.reason === "org_disabled") return "org_disabled";
  if (s.reason) return "off";
  if (!s.linked) return "not_linked";
  return s.consent ? "ready" : "no_consent";
}

/** Bietet der Coach der angemeldeten Person den KI-Planentwurf an? (steuert die Einwilligungskarte) */
export async function aiPlanOfferedToMe(organizationId: string): Promise<boolean> {
  if (!aiStatus().available) return false;
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_ai_plan_draft_offered", { p_org: organizationId });
  return data === true;
}

/** Kataloge für das Modell: globale Übungsbibliothek und kuratierte Grunddatenbank (für alle Organisationen gleich). */
export const loadPlanCatalog = cache(async (): Promise<{ exercises: CatalogExercise[]; foods: CatalogFood[] }> => {
  const supabase = await createClient();
  const [{ data: ex }, { data: fd }] = await Promise.all([
    supabase.from("exercises").select("slug, name_de, name_en, primary_muscle, equipment, difficulty, measure")
      .is("organization_id", null).is("archived_at", null).not("slug", "is", null).order("slug").limit(1000),
    supabase.from("base_foods").select("source_code, name_de, name_en, name_tr, unit, kcal, protein_g, carbs_g, fat_g, fiber_g")
      .eq("curated", true).order("source_code").limit(500),
  ]);
  return {
    exercises: (ex ?? []).map((e) => ({ ...e, slug: e.slug as string })),
    foods: (fd ?? []).map((f) => ({ code: f.source_code, name_de: f.name_de, name_en: f.name_en, name_tr: f.name_tr, unit: f.unit, kcal: f.kcal, protein_g: f.protein_g, carbs_g: f.carbs_g, fat_g: f.fat_g, fiber_g: f.fiber_g })),
  };
});

/** Anamnese, Ziele und Körperdaten des Kunden (nur mit den Rechten der angemeldeten Person, RLS). */
export async function loadPlanClientData(clientId: string, today: string) {
  const supabase = await createClient();
  const [{ data: client }, { data: ana }, { data: weight }, { data: height }] = await Promise.all([
    supabase.from("clients").select("first_name, last_name, email, phone, goals, training_experience, birth_date").eq("id", clientId).maybeSingle(),
    supabase.from("onboarding_responses").select("goals, experience, training_days, available_times, facilities, equipment, nutrition_preferences, restrictions").eq("client_id", clientId).maybeSingle(),
    supabase.from("body_measurements").select("value").eq("client_id", clientId).eq("metric_key", "weight").order("measured_on", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("body_measurements").select("value").eq("client_id", clientId).eq("metric_key", "height").order("measured_on", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (!client) return null;
  const restrictions = ana?.restrictions?.trim() || null;
  // Medikamente, Substanzen, Dosierungen: nie übertragen – nur der Hinweis, dass Einschränkungen bestehen
  const withheld = Boolean(restrictions && isProhibitedRequest(restrictions));
  const goals = [ana?.goals, client.goals && client.goals !== ana?.goals ? client.goals : null].filter(Boolean).join(" · ") || null;
  const exp = (ana?.experience ?? client.training_experience) as PlanClientData["experience"];
  const data: PlanClientData = {
    goals,
    experience: exp && (EXPERIENCES as readonly string[]).includes(exp) ? exp : null,
    trainingDays: ana?.training_days ?? null,
    availableTimes: ana?.available_times ?? null,
    facilities: ana?.facilities ?? [],
    equipment: ana?.equipment ?? null,
    nutritionPreferences: ana?.nutrition_preferences ?? null,
    restrictions: withheld ? null : restrictions,
    restrictionsWithheld: withheld,
    age: ageFrom(client.birth_date, today),
    weightKg: weight?.value != null ? Number(weight.value) : null,
    heightCm: height?.value != null ? Number(height.value) : null,
  };
  return {
    data,
    hasAnamnesis: Boolean(ana),
    firstName: client.first_name,
    names: [client.first_name, client.last_name, `${client.first_name} ${client.last_name}`.trim()].filter((n): n is string => Boolean(n && n.trim())),
    contacts: [client.email, client.phone].filter((c): c is string => Boolean(c)),
  };
}
