"use client";

import Link from "next/link";
import { useT } from "@/i18n/client";
import { intlTag } from "@/i18n/config";
import type { NutrientTotals } from "@/lib/nutrition/calc";

export interface DayGoals { kcal: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null; fromPlan: boolean }

/** Tageskopf: Ring mit verbleibenden Kalorien (bzw. Protein bei ausgeblendeten Kalorien) und drei Makro-Balken. */
export function DaySummary({ totals, goals, hideCalories }: { totals: NutrientTotals; goals: DayGoals; hideCalories: boolean }) {
  const { t, locale } = useT();
  const nf = (v: number) => new Intl.NumberFormat(intlTag(locale)).format(Math.round(v));
  const main = hideCalories ? { eaten: totals.values.protein_g, goal: goals.protein_g } : { eaten: totals.values.kcal, goal: goals.kcal };
  const left = main.goal ? main.goal - main.eaten : null;
  const pct = main.goal ? Math.min(1, main.eaten / main.goal) : 0;
  const r = 52;
  const c = 2 * Math.PI * r;
  const label = left === null
    ? (hideCalories ? t("diary2.proteinEaten") : t("diary2.kcalEaten"))
    : left >= 0 ? (hideCalories ? t("diary2.proteinLeft") : t("diary2.kcalLeft")) : t("diary2.kcalOver");
  const macros = [
    { k: "protein_g" as const, label: t("nutrition.protein"), goal: goals.protein_g },
    { k: "carbs_g" as const, label: t("diary2.carbsShort"), goal: goals.carbs_g },
    { k: "fat_g" as const, label: t("nutrition.fat"), goal: goals.fat_g },
  ];

  return (
    <section className="rounded-xl border border-line bg-surface p-4" aria-label={t("diary.logged")} data-testid="day-summary">
      <div className="flex items-center gap-4">
        <div className="relative size-32 shrink-0">
          <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden>
            <circle cx="60" cy="60" r={r} fill="none" strokeWidth="10" className="stroke-surface-2" />
            {main.goal ? (
              <circle cx="60" cy="60" r={r} fill="none" strokeWidth="10" strokeLinecap="round"
                className={left !== null && left < 0 ? "stroke-warning" : "stroke-gold"}
                strokeDasharray={`${pct * c} ${c}`} />
            ) : null}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-2xl font-semibold tabular-nums" data-testid="ring-value">{nf(left === null ? main.eaten : Math.abs(left))}</span>
            <span className="px-2 text-[11px] leading-tight text-fg-3">{label}</span>
          </div>
        </div>
        <dl className="min-w-0 flex-1 space-y-1 text-sm">
          <div className="flex justify-between gap-2"><dt className="text-fg-3">{t("diary2.goal")}</dt><dd className="tabular-nums">{main.goal ? nf(main.goal) : "–"}</dd></div>
          <div className="flex justify-between gap-2"><dt className="text-fg-3">{t("diary2.eaten")}</dt><dd className="tabular-nums">{nf(main.eaten)}{totals.incomplete[hideCalories ? "protein_g" : "kcal"] ? "*" : ""}</dd></div>
          {!main.goal && <dd><Link href="/kunde/ernaehrung/einstellungen#ziele" className="text-gold underline-offset-2 hover:underline">{t("diary2.setGoal")}</Link></dd>}
          {main.goal && goals.fromPlan && <dd className="text-xs text-fg-3">{t("diary2.goalsFromPlan")}</dd>}
        </dl>
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-3">
        {macros.map((m) => {
          const v = totals.values[m.k];
          const p = m.goal ? Math.min(100, Math.round((v / m.goal) * 100)) : null;
          return (
            <div key={m.k}>
              <dt className="text-xs text-fg-3">{m.label}</dt>
              <dd className="text-sm tabular-nums"><span className="font-semibold">{nf(v)}</span>{m.goal ? <span className="text-fg-3"> / {nf(m.goal)} g</span> : " g"}</dd>
              <dd className="mt-1 h-1.5 rounded-full bg-surface-2" {...(p !== null ? { role: "progressbar", "aria-valuenow": p, "aria-valuemin": 0, "aria-valuemax": 100, "aria-label": m.label } : {})}>
                {p !== null && <span className="block h-full rounded-full bg-gold" style={{ width: `${p}%` }} />}
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}
