import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getLocale } from "@/i18n/server";
import { planWarnings } from "@/lib/coach-tools/plan-warnings";
import { exerciseName } from "@/lib/exercise-name";

/** M17: Übungen eines Plans gegen Beschwerden (Trainings-Kompass) und Ausstattung (Anamnese) des Kunden prüfen. */
export async function loadPlanWarnings(exerciseIds: string[], clientId: string) {
  const supabase = await createClient();
  const ids = Array.from(new Set(exerciseIds)).slice(0, 300);
  const [locale, { data: ex }, { data: limits }, { data: onboarding }, { data: client }] = await Promise.all([
    getLocale(),
    ids.length ? supabase.from("exercises").select("id, name_de, name_en, name_tr, primary_muscle, secondary_muscles, equipment").in("id", ids) : Promise.resolve({ data: [] }),
    supabase.from("body_limits").select("areas").eq("client_id", clientId).maybeSingle(),
    supabase.from("onboarding_responses").select("facilities").eq("client_id", clientId).order("submitted_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("clients").select("first_name").eq("id", clientId).maybeSingle(),
  ]);
  const areas = limits?.areas ?? [];
  const facilities = onboarding?.facilities ?? [];
  const result = planWarnings((ex ?? []).map((e) => ({ id: e.id, name: exerciseName(e, locale), primary: e.primary_muscle, secondary: e.secondary_muscles ?? [], equipment: e.equipment })), areas, facilities);
  return { ...result, clientName: client?.first_name ?? "", hasData: areas.length > 0 || facilities.length > 0 };
}
