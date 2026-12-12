import { redirect } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { z } from "zod";
import { getT } from "@/i18n/server";
import { formatDate, formatNumber } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { loadOrgFeatures } from "@/server/billing";
import { dayForWeekday, loadNutritionStructure } from "@/server/nutrition";
import { isoDateInTz, weekdayIndex } from "@/server/training";
import { analyzeWeek, type WeekDayGoal, type WeekFoodInfo, type WeekLogRow } from "@/lib/nutrition/week-analysis";
import type { EditorDay } from "@/lib/nutrition/plan";
import { buttonClasses } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("nutritionWeek");

const shift = (iso: string, days: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** Wochenauswertung (Mo–So) für Kundinnen und Kunden; respektiert „Kalorien ausblenden“ und „Körpergewicht ausblenden“. */
export default async function NutritionWeekPage({ searchParams }: PageProps<"/kunde/ernaehrung/woche">) {
  const { clientId, membership } = await requireClient();
  if (membership.kind === "personal" && !(await loadOrgFeatures(membership.organizationId)).has("nutrition")) redirect("/kunde/abo?funktion=nutrition");
  const { t, locale } = await getT();
  const today = isoDateInTz(new Date());
  const raw = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).catch(today).parse((await searchParams).date);
  const date = raw > today ? today : raw;
  const weekStart = shift(date, -weekdayIndex(date));
  const weekEnd = shift(weekStart, 6);
  const dates = Array.from({ length: 7 }, (_, i) => shift(weekStart, i));
  const supabase = await createClient();

  const [{ data: settings }, { data: logs }, { data: water }, { data: assignments }, { data: weights }] = await Promise.all([
    supabase.from("client_nutrition_settings").select("hide_calories, hide_body_weight, kcal_goal, protein_goal_g").eq("client_id", clientId).maybeSingle(),
    supabase.from("nutrition_logs").select("log_date, name, food_id, recipe_id, amount, unit, kcal, protein_g, carbs_g, fat_g, fiber_g")
      .eq("client_id", clientId).gte("log_date", weekStart).lte("log_date", weekEnd).limit(2000),
    supabase.from("water_logs").select("log_date, ml").eq("client_id", clientId).gte("log_date", weekStart).lte("log_date", weekEnd),
    supabase.from("nutrition_assignments").select("plan_id, start_date, end_date").eq("client_id", clientId).in("status", ["active", "scheduled"])
      .lte("start_date", weekEnd).or(`end_date.is.null,end_date.gte.${weekStart}`).order("start_date", { ascending: false }),
    supabase.from("body_measurements").select("value").eq("client_id", clientId).eq("metric_key", "weight").lte("measured_on", weekEnd)
      .order("measured_on", { ascending: false }).limit(1),
  ]);
  const hideCalories = settings?.hide_calories ?? false;
  const hideWeight = settings?.hide_body_weight ?? false;

  // Tagesziele: Plan (je Wochentag und gültiger Version) hat Vorrang, sonst eigene Ziele
  const structures = new Map<string, Promise<EditorDay[]>>();
  const goals: WeekDayGoal[] = await Promise.all(dates.map(async (d, i) => {
    const own: WeekDayGoal = { kcal: settings?.kcal_goal ?? null, protein_g: settings?.protein_goal_g ?? null, fiber_g: null, water_ml: null };
    const a = (assignments ?? []).find((x) => x.start_date <= d && (!x.end_date || x.end_date >= d));
    if (!a) return own;
    const { data: versionId } = await supabase.rpc("nutrition_version_on", { p_plan: a.plan_id, p_date: d });
    if (!versionId) return own;
    if (!structures.has(versionId)) structures.set(versionId, loadNutritionStructure(versionId));
    const day = dayForWeekday(await structures.get(versionId)!, i);
    if (!day || !(day.kcal_target || day.protein_target_g)) return { ...own, fiber_g: day?.fiber_target_g ?? null, water_ml: day?.water_target_ml ?? null };
    return { kcal: day.kcal_target, protein_g: day.protein_target_g, fiber_g: day.fiber_target_g, water_ml: day.water_target_ml };
  }));

  const rows = (logs ?? []).map((l) => ({ ...l, amount: Number(l.amount) })) as WeekLogRow[];
  const foodIds = [...new Set(rows.map((l) => l.food_id).filter((x): x is string => Boolean(x)))];
  const { data: foodRows } = foodIds.length
    ? await supabase.from("foods").select("id, sugar_g, salt_g, serving_size").in("id", foodIds)
    : { data: [] as ({ id: string } & WeekFoodInfo)[] };
  const a = analyzeWeek({
    dates, logs: rows, water: water ?? [], goals,
    foods: new Map((foodRows ?? []).map((f) => [f.id, { sugar_g: f.sugar_g === null ? null : Number(f.sugar_g), salt_g: f.salt_g === null ? null : Number(f.salt_g), serving_size: f.serving_size === null ? null : Number(f.serving_size) }])),
    bodyWeightKg: !hideWeight && weights?.[0] ? Number(weights[0].value) : null,
  });

  const nf = (v: number, digits = 0) => formatNumber(v, locale, digits);
  const main = (d: (typeof a.days)[number]) => (hideCalories ? d.protein_g : d.kcal);
  const goalOf = (d: (typeof a.days)[number]) => (hideCalories ? d.goalProtein : d.goalKcal);
  const avgMain = hideCalories ? a.avg.protein_g : a.avg.kcal;
  const avgGoal = hideCalories ? a.avgGoal.protein_g : a.avgGoal.kcal;
  const max = Math.max(1, ...a.days.map((d) => Math.max(main(d), goalOf(d) ?? 0)));
  const names = t("diary2.weekdaysShort").split(",");
  const isThisWeek = weekEnd >= today;
  const nextWeek = shift(weekStart, 7);

  const nutrients: { label: string; value: string; testid: string }[] = [
    { label: t("diary2.weekFiber"), testid: "week-fiber", value: `${nf(a.avg.fiber_g)}${a.avgGoal.fiber_g ? ` / ${nf(a.avgGoal.fiber_g)}` : ""} g` },
    { label: t("diary2.weekSugar"), testid: "week-sugar", value: a.avg.sugar_g === null ? t("diary2.weekNoData") : `${nf(a.avg.sugar_g)} g` },
    { label: t("diary2.weekSalt"), testid: "week-salt", value: a.avg.salt_g === null ? t("diary2.weekNoData") : `${nf(a.avg.salt_g, 1)} g` },
    { label: t("diary2.weekWater"), testid: "week-water", value: a.avg.water_ml === null ? t("diary2.weekNoData") : `${nf(a.avg.water_ml / 1000, 1)}${a.avgGoal.water_ml ? ` / ${nf(a.avgGoal.water_ml / 1000, 1)}` : ""} l` },
    ...(a.proteinPerKg !== null ? [{ label: t("diary2.weekProteinKg"), testid: "week-protein-kg", value: `${nf(a.proteinPerKg, 1)} g` }] : []),
  ];
  const macros = a.macroPct ? [
    { label: t("nutrition.protein"), pct: a.macroPct.protein, cls: "stroke-gold", dot: "bg-gold" },
    { label: t("nutrition.carbs"), pct: a.macroPct.carbs, cls: "stroke-gold/60", dot: "bg-gold/60" },
    { label: t("nutrition.fat"), pct: a.macroPct.fat, cls: "stroke-gold/30", dot: "bg-gold/30" },
  ] : [];
  const r = 40, c = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Link href={`/kunde/ernaehrung?date=${date}`} className={buttonClasses("ghost", "sm")}><ChevronLeft className="size-4" aria-hidden />{t("diary2.weekBack")}</Link>
      </div>
      <nav className="flex items-center justify-between gap-2" aria-label={t("diary.week")}>
        <Link href={`/kunde/ernaehrung/woche?date=${shift(weekStart, -7)}`} className="flex size-11 items-center justify-center rounded-lg hover:bg-surface-2" aria-label={t("diary2.prevWeek")}><ChevronLeft className="size-5" aria-hidden /></Link>
        <div className="min-w-0 text-center">
          <h1 className="text-2xl font-semibold tracking-tight">{isThisWeek ? t("diary2.weekThis") : t("diary2.weekTitle")}</h1>
          <p className="text-sm text-fg-3">{t("diary2.weekRange", { from: formatDate(weekStart, locale), to: formatDate(weekEnd, locale) })}</p>
        </div>
        {nextWeek <= today
          ? <Link href={`/kunde/ernaehrung/woche?date=${nextWeek}`} className="flex size-11 items-center justify-center rounded-lg hover:bg-surface-2" aria-label={t("diary2.nextWeek")}><ChevronRight className="size-5" aria-hidden /></Link>
          : <span className="size-11" />}
      </nav>

      <Card data-testid="week-summary">
        <CardHeader
          title={hideCalories ? t("diary2.weekChartProtein") : t("diary2.weekChart")}
          description={a.trackedDays
            ? `${hideCalories ? t("diary2.weekAvgProtein", { value: nf(avgMain) }) : t("diary2.weekAvg", { value: nf(avgMain) })}${avgGoal ? ` · ${t("diary2.weekGoal", { value: nf(avgGoal) })}` : ""} · ${t("diary2.weekTracked", { count: a.trackedDays })}`
            : t("diary2.weekEmpty")}
        />
        <CardBody>
          <ol className="grid h-44 grid-cols-7 items-end gap-2" aria-label={hideCalories ? t("diary2.weekChartProtein") : t("diary2.weekChart")}>
            {a.days.map((d, i) => {
              const v = main(d), g = goalOf(d);
              const label = `${formatDate(d.date, locale)}: ${nf(v)} ${hideCalories ? "g" : "kcal"}${g ? ` / ${nf(g)}` : ""}`;
              return (
                <li key={d.date} className="relative flex h-full flex-col items-center justify-end gap-1" aria-label={label}>
                  <div className="relative flex w-full flex-1 items-end">
                    {g ? <div aria-hidden className="absolute inset-x-0 border-t border-dashed border-gold/70" style={{ bottom: `${(g / max) * 100}%` }} /> : null}
                    <div aria-hidden className={cn("w-full rounded-t-md", d.date === today ? "bg-gold" : d.count ? "bg-gold/35" : "bg-surface-2")} style={{ height: `${Math.max(3, (v / max) * 100)}%` }} />
                  </div>
                  <span className={cn("text-xs", d.date === today ? "text-gold" : "text-fg-3")} aria-hidden>{names[i]}</span>
                </li>
              );
            })}
          </ol>
          {a.days.some((d) => goalOf(d)) && <p className="mt-2 text-xs text-fg-3">{t("diary2.weekGoalLine")}</p>}
        </CardBody>
      </Card>

      {a.macroPct && (
        <Card>
          <CardHeader title={t("diary2.weekMacros")} />
          <CardBody className="flex items-center gap-6">
            <svg viewBox="0 0 100 100" className="size-28 shrink-0 -rotate-90" aria-hidden>
              <circle cx="50" cy="50" r={r} fill="none" strokeWidth="16" className="stroke-surface-2" />
              {macros.map((m) => {
                const el = <circle key={m.label} cx="50" cy="50" r={r} fill="none" strokeWidth="16" className={m.cls} strokeDasharray={`${(m.pct / 100) * c} ${c}`} strokeDashoffset={-offset} />;
                offset += (m.pct / 100) * c;
                return el;
              })}
            </svg>
            <dl className="min-w-0 flex-1 space-y-2 text-sm" data-testid="week-macros">
              {macros.map((m) => (
                <div key={m.label} className="flex items-center justify-between gap-3">
                  <dt className="flex items-center gap-2"><span className={cn("size-3 rounded-sm", m.dot)} aria-hidden />{m.label}</dt>
                  <dd className="font-semibold tabular-nums">{m.pct} %</dd>
                </div>
              ))}
            </dl>
          </CardBody>
        </Card>
      )}

      {a.trackedDays > 0 && (
        <section aria-labelledby="week-nutrients">
          <h2 id="week-nutrients" className="mb-1 px-1 text-xs font-semibold uppercase tracking-wider text-fg-3">{t("diary2.weekNutrients")}</h2>
          <dl className="divide-y divide-line rounded-xl border border-line bg-surface">
            {nutrients.map((n) => (
              <div key={n.testid} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <dt>{n.label}</dt>
                <dd className="tabular-nums" data-testid={n.testid}>{n.value}</dd>
              </div>
            ))}
          </dl>
          {(a.missing.sugar > 0 || a.missing.salt > 0) && (
            <p className="mt-1 px-1 text-xs text-fg-3">{t("diary2.weekSugar")}/{t("diary2.weekSalt")}: {t("diary2.weekMissing", { count: Math.max(a.missing.sugar, a.missing.salt) })}</p>
          )}
        </section>
      )}

      {a.topFoods.length > 0 && (
        <section aria-labelledby="week-top">
          <h2 id="week-top" className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-fg-3">{t("diary2.weekTop")}</h2>
          <ul className="flex flex-wrap gap-2" data-testid="week-top">
            {a.topFoods.map((f) => (
              <li key={f.name} className="max-w-full truncate rounded-full border border-line bg-surface px-3 py-1.5 text-sm">{f.name} <span className="text-fg-3">{f.count}×</span></li>
            ))}
          </ul>
        </section>
      )}
      <p className="text-xs text-fg-3">{t("nutrition.disclaimer")}</p>
    </div>
  );
}
