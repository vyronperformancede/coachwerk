import { redirect } from "next/navigation";
import { loadOrgFeatures } from "@/server/billing";
import Link from "next/link";
import { BarChart3, ChefHat, ChevronRight, Dumbbell, Pill, ScanText, Settings, ShoppingCart, Timer, Wrench } from "lucide-react";
import { z } from "zod";
import { WaterFromLink } from "./water-from-link";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { loadTrainingNutrition } from "@/server/s-nutrition";
import { hhmm } from "@/lib/nutrition/s2";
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
import { requestTime } from "@/lib/time";
import { GOAL_COLS, loadFasts, loadSuggestions, loadSupplementDay, resolveGoals, trainedOn } from "@/server/nutrition-goals";
import { hasRestGoals } from "@/lib/nutrition/day-goals";
import { FastingTimer } from "@/components/nutrition/fasting-timer";
import { SupplementChecklist } from "@/components/nutrition/supplement-checklist";
import { TargetSuggestionCard } from "@/components/nutrition/target-suggestion";
import { decideOwnTargetAction, refreshOwnTargetAction } from "@/server/nutrition-goals-actions";
import { Badge } from "@/components/ui/feedback";
import { applyCycleKcal } from "@/lib/cycle/phase";
import { loadOwnCycleSync } from "@/server/cycle-sync";
import { menuScanStatus } from "@/server/menu-scan";
import { fridgeRecipeStatus } from "@/server/fridge-recipe";
import { bankBoosted, bankWeekStart, flexMacros, inPause, parsePause, weekBank, type BankMode } from "@/lib/nutrition/smart";
import { EyeballCard, PauseCard, WeekBankCard } from "./smart-cards";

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
  // Auch zukünftige Tage (Mahlzeiten vorplanen), höchstens ein Jahr voraus
  const sp = await searchParams;
  const waterParam = z.coerce.number().int().min(50).max(2000).safeParse(sp.wasser);
  const waterDone = z.coerce.number().int().min(50).max(2000).safeParse(sp.wasser_ok);
  const parsedDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).catch(today).parse((await searchParams).date);
  const date = parsedDate > shift(today, 366) ? today : parsedDate;
  const supabase = await createClient();
  const yesterday = shift(date, -1);

  const [{ data: settings }, { data: assignment }, { data: logs }, { data: water }, { data: feedback }, { data: saved }, { data: favs }, { data: week }, { data: yest }, { data: photoRows }] = await Promise.all([
    supabase.from("client_nutrition_settings").select(`hide_calories, pause_from, pause_until, pause_mode, week_start, bank_mode, bank_boost, bank_protein_fixed, ${GOAL_COLS}`).eq("client_id", clientId).maybeSingle(),
    supabase.from("nutrition_assignments").select("plan_id, nutrition_plans(name)").eq("client_id", clientId).in("status", ["active", "scheduled"])
      .lte("start_date", date).or(`end_date.is.null,end_date.gte.${date}`).order("start_date", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("nutrition_logs").select("id, slot, name, amount, unit, kcal, protein_g, carbs_g, fat_g, fiber_g, food_id, recipe_id, portion_label").eq("client_id", clientId).eq("log_date", date).order("created_at"),
    supabase.from("water_logs").select("ml").eq("client_id", clientId).eq("log_date", date).maybeSingle(),
    supabase.from("nutrition_feedback").select("id, body, created_at").eq("client_id", clientId).eq("log_date", date).order("created_at"),
    supabase.from("saved_meals").select("id, name").eq("client_id", clientId).order("created_at", { ascending: false }).limit(20),
    supabase.from("food_favorites").select("food_id").eq("user_id", user.id),
    // ±6 Tage: deckt jede Ernährungswoche ab, egal an welchem Tag sie beginnt
    supabase.from("nutrition_logs").select("log_date, kcal, protein_g, carbs_g, fat_g").eq("client_id", clientId).gte("log_date", shift(date, -6)).lte("log_date", shift(date, 6)),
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
  const isToday = date === today;
  // Trainings-/Ruhetag nur bestimmen, wenn eigene Ruhetag-Ziele gesetzt sind (spart die Abfrage sonst)
  const own = resolveGoals(settings, date, !planGoals && hasRestGoals(settings) ? await trainedOn(clientId, date) : false);
  // Zyklusbasierter Kalorienzuschlag (Lutealphase): nur eigene Ziele, nie ein Plan vom Coach
  const cycle = await loadOwnCycleSync(clientId, membership.organizationId, date);
  const cycleKcal = cycle?.settings.adapt_nutrition ? cycle.advice.kcalDelta : 0;
  const goals: DayGoals = planGoals
    ? { kcal: planDay!.kcal_target, protein_g: planDay!.protein_target_g, carbs_g: planDay!.carbs_target_g, fat_g: planDay!.fat_target_g, fromPlan: true }
    : applyCycleKcal({ kcal: own.kcal, protein_g: own.protein_g, carbs_g: own.carbs_g, fat_g: own.fat_g, fromPlan: false }, cycleKcal);
  const cycleNote = cycleKcal > 0 ? (planGoals ? "plan" : goals.kcal != null && !settings?.hide_calories ? "own" : null) : null;
  const dayType = planGoals ? (planDay!.kind === "custom" ? null : planDay!.kind) : own.dayType;
  const [suggestions, fasts, supplements, menuScan, fridge, trainingNutrition] = await Promise.all([
    isToday && settings?.adaptive_enabled ? loadSuggestions(clientId, 1) : Promise.resolve([]),
    isToday ? loadFasts(clientId, 2) : Promise.resolve([]),
    loadSupplementDay(clientId, date),
    isToday ? menuScanStatus(membership.organizationId) : Promise.resolve(null),
    isToday ? fridgeRecipeStatus(membership.organizationId) : Promise.resolve(null),
    isToday ? loadTrainingNutrition(clientId, date) : Promise.resolve(null),
  ]);
  const trainingWindowToday = trainingNutrition?.next?.offset === 0 ? trainingNutrition.next.window : null;
  const suggestion = suggestions[0] && (suggestions[0].status === "pending" || (await requestTime()) - new Date(suggestions[0].created_at).getTime() < 7 * 86_400_000) && suggestions[0].status !== "dismissed" && suggestions[0].status !== "accepted" ? suggestions[0] : null;
  const activeFast = fasts.find((f) => !f.ended_at) ?? null;
  const lastFast = fasts.find((f) => f.ended_at) ?? null;
  const fastingCard = isToday && (activeFast || lastFast)
    ? <FastingTimer compact active={activeFast} last={lastFast} defaultHours={(activeFast ?? lastFast)?.target_hours ?? 16} />
    : null;
  const weekStart = bankWeekStart(date, settings?.week_start ?? 0);
  const weekEnd = shift(weekStart, 6);
  const sum = (rows: NonNullable<typeof week>, k: "kcal" | "protein_g" | "carbs_g" | "fat_g") => rows.reduce((s, r) => s + Number(r[k] ?? 0), 0);
  const weekDays = Array.from({ length: 7 }, (_, i) => shift(weekStart, i)).map((d) => {
    const rows = (week ?? []).filter((r) => r.log_date === d);
    return { date: d, kcal: sum(rows, "kcal"), protein: sum(rows, "protein_g"), carbs: sum(rows, "carbs_g"), fat: sum(rows, "fat_g"), count: rows.length };
  });

  // Tracking-Pause (N12) und Wochen-Kalorienkonto (N4)
  const pause = parsePause(settings);
  const showPause = !!pause && pause.until >= today;
  const weekDone = weekEnd < today;
  const bank = goals.kcal && !settings?.hide_calories && weekStart <= today
    ? weekBank(goals.kcal, weekDays, weekDone ? shift(weekEnd, 1) : today, (d) => inPause(pause, d), {
      boost: settings?.bank_boost ?? undefined, mode: (settings?.bank_mode ?? "even") as BankMode, trainingDays: settings?.training_weekdays ?? [],
    })
    : null;
  const proteinFixed = settings?.bank_protein_fixed ?? true;
  // Makros für den heutigen Vorschlag (Protein fix, KH/Fett gleichen aus)
  const todayMacros = bank?.perDay != null && !weekDone ? flexMacros(goals, bank.perDay, proteinFixed) : null;
  // Wochenansicht im Tageskopf: Wochenziel − bisher = übrig (gezählte Tage, ohne Pause)
  const countedDays = weekDays.filter((d) => !inPause(pause, d.date));
  const weekView = bank ? {
    goal: bank.budget, eaten: bank.eaten, daysLeft: bank.daysLeft, today: weekDone ? null : bank.perDay,
    macros: { protein_g: countedDays.reduce((s, d) => s + d.protein, 0), carbs_g: countedDays.reduce((s, d) => s + d.carbs, 0), fat_g: countedDays.reduce((s, d) => s + d.fat, 0) },
    macroGoals: {
      protein_g: goals.protein_g != null ? goals.protein_g * countedDays.length : null,
      carbs_g: goals.carbs_g != null ? goals.carbs_g * countedDays.length : null,
      fat_g: goals.fat_g != null ? goals.fat_g * countedDays.length : null,
    },
  } : null;

  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-20 lg:pb-0">
      {waterParam.success && <WaterFromLink ml={waterParam.data} today={today} />}
      {waterDone.success && <Alert tone="success" data-testid="water-from-link">{t("healthSync.siri.waterAdded", { ml: String(waterDone.data) })}</Alert>}
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t("diary.title")}</h1>
        <div className="flex gap-1">
          <Link href="/kunde/ernaehrung/werkzeuge" className={buttonClasses("ghost", "sm")} aria-label={t("nutriTools.hub.title")} data-testid="tools-link"><Wrench className="size-4" aria-hidden /></Link>
          <Link href="/kunde/ernaehrung/fasten" className={buttonClasses("ghost", "sm")} aria-label={t("nutriGoals.fasting.pageTitle")}><Timer className="size-4" aria-hidden /></Link>
          <Link href="/kunde/ernaehrung/supplements" className={buttonClasses("ghost", "sm")} aria-label={t("nutriGoals.supplements.pageTitle")}><Pill className="size-4" aria-hidden /></Link>
          <Link href={`/kunde/ernaehrung/woche?date=${date}`} className={buttonClasses("ghost", "sm")} aria-label={t("diary2.weekLink")}><BarChart3 className="size-4" aria-hidden /></Link>
          <Link href="/kunde/ernaehrung/einkaufsliste" className={buttonClasses("ghost", "sm")} aria-label={t("diary.shoppingList")}><ShoppingCart className="size-4" aria-hidden /></Link>
          <Link href="/kunde/ernaehrung/einstellungen" className={buttonClasses("ghost", "sm")} aria-label={t("diary.settings")}><Settings className="size-4" aria-hidden /></Link>
        </div>
      </div>
      <WeekStrip date={date} today={today} weekStart={weekStart} filled={weekDays.filter((d) => d.count > 0).map((d) => d.date)} />
      {date > today && <Alert tone="info" data-testid="future-day">{t("diary3.futureDay")}</Alert>}
      {showPause && <PauseCard pause={pause} today={today} date={date} />}
      {dayType && (
        <div data-testid="day-type">
          <Badge tone={dayType === "training" ? "gold" : "neutral"}>
            {goals.kcal && !(settings?.hide_calories)
              ? t("nutriGoals.dayType.chip", { type: t(`nutriGoals.dayType.${dayType}`), kcal: goals.kcal })
              : t(`nutriGoals.dayType.${dayType}`)}
          </Badge>
        </div>
      )}
      {trainingWindowToday && (
        <Link href="/kunde/ernaehrung/rund-ums-training" data-testid="training-window-card"
          className="flex min-h-11 items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-sm hover:border-gold">
          <Dumbbell className="size-4 shrink-0 text-gold" aria-hidden />
          <span className="min-w-0 flex-1">
            {t("sNutrition.window.card", { time: hhmm(trainingWindowToday.start), from: hhmm(trainingWindowToday.pre.from), to: hhmm(trainingWindowToday.pre.to), post: hhmm(trainingWindowToday.post.to) })}
            <span className="block text-xs text-gold">{t("sNutrition.window.cardLink")}</span>
          </span>
        </Link>
      )}
      <Diary
        date={date}
        today={today}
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
        photos={photos}
        canChat={membership.kind !== "personal"}
        week={weekView}
      />
      {bank && goals.kcal && <WeekBankCard bank={bank} goal={goals.kcal} weekDone={weekDone} hasPause={weekDays.some((d) => inPause(pause, d.date))}
        dates={weekDays.map((d) => d.date)} today={today} todayMacros={todayMacros} boosted={bankBoosted(settings?.bank_boost)} />}
      {isToday && (
        <Link href="/kunde/ernaehrung/werkzeuge" data-testid="tools-card"
          className="flex min-h-11 items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 hover:border-gold">
          <Wrench className="size-5 shrink-0 text-gold" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold">{t("nutriTools.hub.title")}</span>
            <span className="block text-xs text-fg-3">{t("nutriTools.hub.entry")}</span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-fg-3" aria-hidden />
        </Link>
      )}
      {menuScan && menuScan.state !== "off" && menuScan.state !== "trial" && (
        <Link href="/kunde/ernaehrung/speisekarte" data-testid="menu-scan-link"
          className="flex min-h-11 items-center gap-3 rounded-xl border border-gold/40 bg-surface px-4 py-3 hover:border-gold">
          <ScanText className="size-5 shrink-0 text-gold" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold">{t("menuScan.entryTitle")}</span>
            <span className="block text-xs text-fg-3">{t("menuScan.entryText")}</span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-fg-3" aria-hidden />
        </Link>
      )}
      {fridge && fridge.state !== "off" && fridge.state !== "trial" && (
        <Link href="/kunde/ernaehrung/kuehlschrank" data-testid="fridge-link"
          className="flex min-h-11 items-center gap-3 rounded-xl border border-gold/40 bg-surface px-4 py-3 hover:border-gold">
          <ChefHat className="size-5 shrink-0 text-gold" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold">{t("fridge.entryTitle")}</span>
            <span className="block text-xs text-fg-3">{t("fridge.entryText")}</span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-fg-3" aria-hidden />
        </Link>
      )}
      {!assignment && <Alert tone="info">{t("diary.noPlan")}</Alert>}
      {suggestion && (
        <TargetSuggestionCard s={suggestion} canDecide={membership.kind === "personal"} decide={decideOwnTargetAction}
          refresh={suggestion.status === "insufficient" ? refreshOwnTargetAction : undefined} />
      )}
      {cycleNote && (
        <div className="space-y-1" data-testid="cycle-kcal">
          {cycleNote === "own" && <Badge tone="gold">{t("cycleSync.kcalChip", { kcal: cycleKcal })}</Badge>}
          <p className="text-xs text-fg-3">{cycleNote === "own" ? t("cycleSync.kcalHint", { kcal: cycleKcal }) : t("cycleSync.kcalPlanHint")}</p>
        </div>
      )}
      {fastingCard}
      {!settings?.hide_calories && <EyeballCard />}
      {!showPause && <PauseCard pause={null} today={today} date={date} />}
      {supplements.hasAny && <SupplementChecklist compact date={date} due={supplements.due} taken={supplements.taken} />}
      {microList.length > 0 && <MicroTable items={microList} title={t("nutritionExt.micros.today")} />}
      <p className="text-xs text-fg-3">{t("nutrition.disclaimer")} {t("nutrition.offAttribution")}</p>
    </div>
  );
}
