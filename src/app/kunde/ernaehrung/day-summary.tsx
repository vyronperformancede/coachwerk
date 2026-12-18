"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useT } from "@/i18n/client";
import { intlTag } from "@/i18n/config";
import { cn } from "@/components/ui/cn";
import type { NutrientTotals } from "@/lib/nutrition/calc";

export interface DayGoals { kcal: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null; fromPlan: boolean }
type MacroKey = "protein_g" | "carbs_g" | "fat_g";
/** Wochenansicht des Tageskopfs (aus dem Wochenkonto): Wochenziel, bisher gegessen, Makros der Woche. */
export interface WeekView {
  goal: number; eaten: number; daysLeft: number; today: number | null;
  macros: Record<MacroKey, number>; macroGoals: Record<MacroKey, number | null>;
}
const SCOPE_KEY = "cw-diary-scope";

/**
 * Tageskopf im Tagebuch: kompakte Rechnung „Ziel − Bisher = Übrig“ (bei ausgeblendeten Kalorien mit Protein)
 * und darunter die drei Makros mit schmalen Balken.
 */
export function DaySummary({ totals, goals, hideCalories, week = null }: { totals: NutrientTotals; goals: DayGoals; hideCalories: boolean; week?: WeekView | null }) {
  const { t, locale } = useT();
  const nf = (v: number) => new Intl.NumberFormat(intlTag(locale)).format(Math.round(v));
  // Schalter Tag/Woche (nur mit Wochenkonto); Auswahl bleibt im Browser gespeichert
  const [scope, setScope] = useState<"day" | "week">("day");
  // eslint-disable-next-line react-hooks/set-state-in-effect -- einmaliges Laden aus localStorage nach dem Mounten
  useEffect(() => { if (localStorage.getItem(SCOPE_KEY) === "week") setScope("week"); }, []);
  const pick = (s: "day" | "week") => { setScope(s); localStorage.setItem(SCOPE_KEY, s); };
  const weekMode = scope === "week" && !!week && !hideCalories;
  const unit = hideCalories ? t("diary3.proteinG") : t("diary3.kcal");
  const main = weekMode ? { eaten: week!.eaten, goal: week!.goal } : hideCalories ? { eaten: totals.values.protein_g, goal: goals.protein_g } : { eaten: totals.values.kcal, goal: goals.kcal };
  const left = main.goal ? main.goal - main.eaten : null;
  const incomplete = totals.incomplete[hideCalories ? "protein_g" : "kcal"];
  const macros = ([
    { k: "fat_g" as const, label: t("nutrition.fat") },
    { k: "carbs_g" as const, label: t("diary2.carbsShort") },
    { k: "protein_g" as const, label: t("nutrition.protein") },
  ]).map((m) => ({ ...m, goal: weekMode ? week!.macroGoals[m.k] : goals[m.k], value: weekMode ? week!.macros[m.k] : totals.values[m.k] }));
  const cell = (value: string, label: string, accent = false) => (
    <div className="min-w-0 text-center">
      <dd className={cn("truncate text-base font-semibold tabular-nums", accent ? "text-gold" : "text-fg")}>{value}</dd>
      <dt className="text-xs text-fg-3">{label}</dt>
    </div>
  );
  const op = (s: string) => <span className="pb-4 text-lg text-fg-3" aria-hidden>{s}</span>;

  return (
    <section className="rounded-xl border border-line bg-surface px-3 py-3" aria-label={t("diary.logged")} data-testid="day-summary">
      {week && !hideCalories && (
        <div className="mb-2 flex justify-center">
          <div role="group" aria-label={t("smart.nutrition.scope.label")} className="inline-flex rounded-lg bg-surface-2 p-0.5 text-xs" data-testid="diary-scope">
            {(["day", "week"] as const).map((s) => (
              <button key={s} type="button" aria-pressed={scope === s} onClick={() => pick(s)} data-testid={`diary-scope-${s}`}
                className={cn("min-h-9 min-w-20 rounded-md px-3 font-medium", scope === s ? "bg-gold text-black" : "text-fg-2 hover:text-fg")}>
                {t(`smart.nutrition.scope.${s}`)}
              </button>
            ))}
          </div>
        </div>
      )}
      {main.goal ? (
        <dl className="grid grid-cols-[1fr_auto_1fr_auto_1fr] items-end gap-1" data-testid="day-equation">
          {cell(`${nf(main.goal)}`, weekMode ? t("smart.nutrition.scope.weekGoal") : `${t("diary3.goal")} (${unit})`)}
          {op("−")}
          {cell(`${nf(main.eaten)}${incomplete ? "*" : ""}`, t("diary3.eaten"))}
          {op("=")}
          <div className="min-w-0 text-center">
            <dd className={cn("truncate text-base font-semibold tabular-nums", left! < 0 ? "text-warning" : "text-gold")} data-testid="ring-value">{nf(Math.abs(left!))}</dd>
            <dt className="text-xs text-fg-3">{left! < 0 ? t("diary3.over") : t("diary3.left")}</dt>
          </div>
        </dl>
      ) : (
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm"><span className="text-base font-semibold tabular-nums" data-testid="ring-value">{nf(main.eaten)}</span> <span className="text-fg-3">{unit}</span></p>
          <Link href="/kunde/ernaehrung/einstellungen#ziele" className="text-sm text-gold underline-offset-2 hover:underline">{t("diary2.setGoal")}</Link>
        </div>
      )}
      <dl className="mt-3 grid grid-cols-3 gap-3 border-t border-line pt-3">
        {macros.map((m) => {
          const v = m.value;
          const p = m.goal ? Math.min(100, Math.round((v / m.goal) * 100)) : null;
          return (
            <div key={m.k} className="text-center">
              <dt className="text-xs font-medium text-fg-2">{m.label}</dt>
              <dd className="mx-auto mt-1 h-1 w-full max-w-24 rounded-full bg-surface-2" {...(p !== null ? { role: "progressbar", "aria-valuenow": p, "aria-valuemin": 0, "aria-valuemax": 100, "aria-label": m.label } : {})}>
                {p !== null && <span className={cn("block h-full rounded-full", v > (m.goal ?? 0) ? "bg-warning" : "bg-gold")} style={{ width: `${p}%` }} />}
              </dd>
              <dd className="mt-1 text-xs tabular-nums text-fg-2">{nf(v)}{m.goal ? `/${nf(m.goal)}` : ""} g</dd>
            </div>
          );
        })}
      </dl>
      {weekMode && (
        <p className="mt-2 text-center text-xs text-fg-3" data-testid="week-scope-info">
          {week!.today != null ? t("smart.nutrition.scope.info", { n: week!.daysLeft, kcal: nf(week!.today) }) : t("smart.nutrition.scope.infoDone")}
        </p>
      )}
      {!weekMode && main.goal && goals.fromPlan ? <p className="mt-2 text-center text-[11px] text-fg-3">{t("diary2.goalsFromPlan")}</p> : null}
    </section>
  );
}
