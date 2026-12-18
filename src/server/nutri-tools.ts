import "server-only";
import { createClient } from "@/lib/supabase/server";
import { loadDayGoalsAndEaten } from "@/server/menu-scan";
import type { Macros, PuzzleFood } from "@/lib/nutrition/tools";

const shift = (iso: string, days: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** Häufige Lebensmittel der letzten 60 Tage (plus Favoriten), mit Nährwerten je 100 g/ml. */
export async function loadFrequentFoods(clientId: string, userId: string, today: string, limit = 40): Promise<PuzzleFood[]> {
  const supabase = await createClient();
  const [{ data: logs }, { data: favs }] = await Promise.all([
    supabase.from("nutrition_logs").select("food_id").eq("client_id", clientId).not("food_id", "is", null)
      .gte("log_date", shift(today, -60)).lte("log_date", today).limit(2000),
    supabase.from("food_favorites").select("food_id").eq("user_id", userId).limit(100),
  ]);
  const counts = new Map<string, number>();
  for (const l of logs ?? []) if (l.food_id) counts.set(l.food_id, (counts.get(l.food_id) ?? 0) + 1);
  for (const f of favs ?? []) counts.set(f.food_id, (counts.get(f.food_id) ?? 0) + 2);
  const ids = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([id]) => id);
  if (!ids.length) return [];
  const { data: foods } = await supabase.from("foods").select("id, name, brand, unit, kcal, protein_g, carbs_g, fat_g").in("id", ids);
  const byId = new Map((foods ?? []).map((f) => [f.id, f]));
  return ids.flatMap((id) => {
    const f = byId.get(id);
    if (!f || f.kcal == null) return [];
    return [{
      id: f.id, name: f.brand ? `${f.name} (${f.brand})` : f.name, unit: f.unit as "g" | "ml",
      per100: { kcal: Number(f.kcal), protein: Number(f.protein_g ?? 0), carbs: Number(f.carbs_g ?? 0), fat: Number(f.fat_g ?? 0) },
    }];
  });
}

/** Restmakros für heute (null, wenn keine Kalorienziele gesetzt sind). */
export async function loadRemaining(clientId: string, date: string): Promise<Macros | null> {
  const { goals, eaten } = await loadDayGoalsAndEaten(clientId, date);
  if (!goals.kcal) return null;
  const rest = (g: number | null, e: number) => (g == null ? 0 : Math.max(0, Math.round(g - e)));
  return { kcal: rest(goals.kcal, eaten.kcal), protein: rest(goals.protein_g, eaten.protein_g), carbs: rest(goals.carbs_g, eaten.carbs_g), fat: rest(goals.fat_g, eaten.fat_g) };
}

/** Protein-Verteilung: Einträge der letzten 7 Tage (inkl. heute) und das letzte Körpergewicht. */
export async function loadProteinData(clientId: string, today: string): Promise<{ logs: { day: string; slot: string; protein: number }[]; weightKg: number | null }> {
  const supabase = await createClient();
  const [{ data: logs }, { data: weight }] = await Promise.all([
    supabase.from("nutrition_logs").select("log_date, slot, protein_g").eq("client_id", clientId).gte("log_date", shift(today, -6)).lte("log_date", today).limit(3000),
    supabase.from("body_measurements").select("value").eq("client_id", clientId).eq("metric_key", "weight").order("measured_on", { ascending: false }).limit(1).maybeSingle(),
  ]);
  return {
    logs: (logs ?? []).map((l) => ({ day: l.log_date, slot: l.slot, protein: Number(l.protein_g ?? 0) })),
    weightKg: weight?.value != null ? Number(weight.value) : null,
  };
}

/** Koffein-Uhr: Einträge der letzten 36 Stunden (gestern Abend wirkt heute noch nach). */
export async function loadCaffeineLogs(clientId: string): Promise<{ id: string; takenAt: string; mg: number; kind: string }[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("caffeine_logs").select("id, taken_at, mg, kind").eq("client_id", clientId)
    .gte("taken_at", new Date(Date.now() - 36 * 3_600_000).toISOString()).order("taken_at").limit(100);
  return (data ?? []).map((l) => ({ id: l.id, takenAt: l.taken_at, mg: l.mg, kind: l.kind }));
}
