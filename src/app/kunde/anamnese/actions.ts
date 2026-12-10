"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import type { ActionState } from "@/lib/action-state";

const FACILITIES = ["gym", "home", "outdoor", "studio", "other"] as const;
const opt = (max: number) => z.string().trim().max(max).transform((v) => v || null);

const schema = z.object({
  goals: z.string().trim().min(1).max(2000),
  experience: z.enum(["none", "beginner", "intermediate", "advanced"]),
  training_days: z.union([z.literal(""), z.coerce.number().int().min(0).max(7)]).transform((v) => (v === "" ? null : v)),
  available_times: opt(500),
  facilities: z.array(z.enum(FACILITIES)).max(FACILITIES.length),
  equipment: opt(1000),
  nutrition_preferences: opt(1000),
  restrictions: opt(2000),
  health_consent: z.boolean(),
});

/** Anamnesebogen speichern – nur der Kunde selbst (RLS). Gesundheitsangaben nur mit ausdrücklicher Einwilligung. */
export async function saveAnamnesisAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { clientId, membership } = await requireClient();
  const parsed = schema.safeParse({
    goals: form.get("goals") ?? "",
    experience: form.get("experience"),
    training_days: form.get("training_days") ?? "",
    available_times: form.get("available_times") ?? "",
    facilities: form.getAll("facilities"),
    equipment: form.get("equipment") ?? "",
    nutrition_preferences: form.get("nutrition_preferences") ?? "",
    restrictions: form.get("restrictions") ?? "",
    health_consent: form.get("health_consent") === "on",
  });
  if (!parsed.success) return { error: "errors.validation" };
  const { health_consent, ...values } = parsed.data;
  if (values.restrictions && !health_consent) return { error: "anamnesis.consentRequired" };
  const supabase = await createClient();
  const { data: existing } = await supabase.from("onboarding_responses").select("id, health_consent_at").eq("client_id", clientId).maybeSingle();
  const consentAt = values.restrictions ? (existing?.health_consent_at ?? new Date().toISOString()) : null;
  const row = { ...values, health_consent_at: consentAt };
  const { error } = existing
    ? await supabase.from("onboarding_responses").update(row).eq("id", existing.id)
    : await supabase.from("onboarding_responses").insert({ ...row, client_id: clientId, organization_id: membership.organizationId });
  if (error) return { error: "errors.generic" };
  revalidatePath("/kunde");
  redirect("/kunde/anamnese?gespeichert=1");
}
