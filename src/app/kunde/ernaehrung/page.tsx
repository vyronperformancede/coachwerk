import { redirect } from "next/navigation";
import { loadOrgFeatures } from "@/server/billing";
import Link from "next/link";
import { BarChart3, Settings, ShoppingCart } from "lucide-react";
import { z } from "zod";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { dayForWeekday, loadNutritionStructure, loadRecipeRefs } from "@/server/nutrition";
import { cleanMicros, type Micros } from "@/lib/nutrition/micros";
import { MicroTable } from "@/components/nutrition/micro-table";
import { isoDateInTz, weekdayIndex } from "@/server/training";
import { buttonClasses } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Diary, type DiaryLog } from "./diary";
import type { DayGoals } from "./day-summary";
import { WeekStrip } from "./week-strip";
import type { MealPhoto } from "./meal-photos";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("nutrition");

const shift = (iso: string, days: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

export default async function ClientNutritionPage({ searchParams }: PageProps<"/kunde/ernaehrung">) {
  const { clientId, user, membership } = await requireClient();
  // Persönlicher Bereich ohne Tariffunktion: Hinweis auf das Abo statt einer Seite, die nicht speichern kann
  if (membership.kind === "personal" && !(await loadOrgFeatures(membership.organizationId)).has("nutrition")) redirect("/kunde/abo?funktion=nutrition");
  const { t } = await getT();
  const today = isoDateInTz(new Date());
  const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).catch(today).parse((await searchParams).date);
  const supabase = await createClient();
  const weekStart = shift(date, -weekdayIndex(date));
  const weekEnd = shift(weekStart, 6);
  const yesterday = shift(date, -1);

  const [{ data: settings }, { data: assignment }, { data: logs }, { data: water }, { data: feedback }, { data: saved }, { data: favs }, { data: week }, { data: yest }, { data: photoRows }] = await Promise.all([
    supabase.from("client_nutrition_settings").select("hide_calories, kcal_goal, protein_goal_g, carbs_goal_g, fat_goal_g").eq("client_id", clientId).maybeSingle(),
    supabase.from("nutrition_assignments").select("plan_id, nutrition_plans(name)").eq("client_id", clientId).in("status", ["active", "scheduled"])
      .lte("start_date", date).or(`end_date.is.null,end_date.gte.${date}`).order("start_date", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("nutrition_logs").select("id, slot, name, amount, unit, kcal, protein_g, carbs_g, fat_g, fiber_g, food_id, recipe_id, portion_label").eq("client_id", clientId).eq("log_date", date).order("created_at"),
    supabase.from("water_logs").select("ml").eq("client_id", clientId).eq("log_date", date).maybeSingle(),
    supabase.from("nutrition_feedback").select("id, body, created_at").eq("client_id", clientId).eq("log_date", date).order("created_at"),
    supabase.from("saved_meals").select("id, name").eq("client_id", clientId).order("created_at", { ascending: false }).limit(20),
    supabase.from("food_favorites").select("food_id").eq("user_id", user.id),
    supabase.from("nutrition_logs").select("log_date, kcal, protein_g").eq("client_id", clientId).gte("log_date", weekStart).lte("log_date", weekEnd),
    supabase.from("nutrition_logs").select("slot").eq("client_id", clientId).eq("log_date", yesterday).limit(200),
    supabase.from("meal_photos").select("id, file_id, slot, note, created_at, meal_photo_comments(id, body, is_staff, author_id, created_at)")
      .eq("client_id", clientId).eq("log_date", date).order("created_at").limit(60),
  ]);
  const photos: MealPhoto[] = (photoRows ?? []).map((p) => ({
    id: p.id, file_id: p.file_id, slot: p.slot, note: p.note, created_at: p.created_at,
    comments: [...(p.meal_photo_comments ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((c) => ({ id: c.id, body: c.body, is_staff: c.is_staff, mine: c.author_id === user.id, created_at: c.created_at })),
  }));

  let planDay = null;
  if (assignment) {
    const { data: versionId } = await supabase.rpc("nutrition_version_on", { p_plan: assignment.plan_id, p_date: date });
    if (versionId) planDay = dayForWeekday(await loadNutritionStructure(versionId), weekdayIndex(date)) ?? null;
  }
  // Mikronährstoffe des Tages aus den hinterlegten Lebensmittelangaben (freie Einträge zählen als „ohne Angabe“)
  const foodIds = [...new Set((logs ?? []).map((l) => l.food_id).filter((x): x is string => Boolean(x)))];
  const [{ data: logFoods }, recipeRefs] = await Promise.all([
    foodIds.length ? supabase.from("foods").select("id, micros, serving_size").in("id", foodIds) : Promise.resolve({ data: [] as { id: string; micros: unknown; serving_size: number | null }[] }),
    loadRecipeRefs([...new Set((logs ?? []).map((l) => l.recipe_id).filter((x): x is string => Boolean(x)))]),
  ]);
  const microList: { micros: Micros; grams: number }[] = (logs ?? []).flatMap((l) => {
    if (l.food_id) {
      const f = logFoods?.find((x) => x.id === l.food_id);
      const grams = l.unit === "serving" ? (f?.serving_size ? Number(l.amount) * Number(f.serving_size) : 0) : Number(l.amount);
      return [{ micros: grams ? cleanMicros(f?.micros) : {}, grams }];
    }
    const r = l.recipe_id ? recipeRefs.get(l.recipe_id) : undefined;
    if (r) return r.ingredients.map((i) => ({ micros: i.food.micros ?? {}, grams: (i.amount * Number(l.amount)) / Math.max(r.servings, 0.01) }));
    return [{ micros: {}, grams: 0 }];
  });
  const planGoals = planDay && (planDay.kcal_target || planDay.protein_target_g);
  const goals: DayGoals = planGoals
    ? { kcal: planDay!.kcal_target, protein_g: planDay!.protein_target_g, carbs_g: planDay!.carbs_target_g, fat_g: planDay!.fat_target_g, fromPlan: true }
    : { kcal: settings?.kcal_goal ?? null, protein_g: settings?.protein_goal_g ?? null, carbs_g: settings?.carbs_goal_g ?? null, fat_g: settings?.fat_goal_g ?? null, fromPlan: false };
  const weekDays = Array.from({ length: 7 }, (_, i) => shift(weekStart, i)).map((d) => {
    const rows = (week ?? []).filter((r) => r.log_date === d);
    return { date: d, kcal: rows.reduce((s, r) => s + Number(r.kcal ?? 0), 0), protein: rows.reduce((s, r) => s + Number(r.protein_g ?? 0), 0), count: rows.length };
  });

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t("diary.title")}</h1>
        <div className="flex gap-1">
          <Link href={`/kunde/ernaehrung/woche?date=${date}`} className={buttonClasses("ghost", "sm")} aria-label={t("diary2.weekLink")}><BarChart3 className="size-4" aria-hidden /></Link>
          <Link href="/kunde/ernaehrung/einkaufsliste" className={buttonClasses("ghost", "sm")} aria-label={t("diary.shoppingList")}><ShoppingCart className="size-4" aria-hidden /></Link>
          <Link href="/kunde/ernaehrung/einstellungen" className={buttonClasses("ghost", "sm")} aria-label={t("diary.settings")}><Settings className="size-4" aria-hidden /></Link>
        </div>
      </div>
      <WeekStrip date={date} today={today} weekStart={weekStart} filled={weekDays.filter((d) => d.count > 0).map((d) => d.date)} />
      {!assignment && <Alert tone="info">{t("diary.noPlan")}</Alert>}
      <Diary
        date={date}
        yesterday={yesterday}
        yesterdaySlots={[...new Set((yest ?? []).map((r) => r.slot))]}
        goals={goals}
        hideCalories={settings?.hide_calories ?? false}
        planName={assignment?.nutrition_plans?.name ?? null}
        planDay={planDay}
        logs={(logs ?? []) as DiaryLog[]}
        waterMl={water?.ml ?? 0}
        feedback={(feedback ?? []).map((f) => f.body)}
        savedMeals={saved ?? []}
        favoriteIds={(favs ?? []).map((f) => f.food_id)}
        week={weekDays}
        photos={photos}
        canChat={membership.kind !== "personal"}
      />
      {microList.length > 0 && <MicroTable items={microList} title={t("nutritionExt.micros.today")} />}
      <p className="text-xs text-fg-3">{t("nutrition.disclaimer")} {t("nutrition.offAttribution")}</p>
    </div>
  );
}
