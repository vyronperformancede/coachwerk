"use client";
import { useT } from "@/i18n/client";
import type { NutrientTotals } from "@/lib/nutrition/calc";
import { cn } from "@/components/ui/cn";

/** Kompakte Makro-Übersicht mit optionalen Zielwerten. Unvollständige Summen werden markiert. */
export function MacroSummary({ totals, targets, hideCalories = false, className }: {
  totals: NutrientTotals;
  targets?: { kcal?: number | null; protein_g?: number | null; carbs_g?: number | null; fat_g?: number | null };
  hideCalories?: boolean;
  className?: string;
}) {
  const { t } = useT();
  const rows = [
    ...(hideCalories ? [] : [{ k: "kcal" as const, label: t("nutrition.kcal"), unit: "" }]),
    { k: "protein_g" as const, label: t("nutrition.protein"), unit: " g" },
    { k: "carbs_g" as const, label: t("nutrition.carbs"), unit: " g" },
    { k: "fat_g" as const, label: t("nutrition.fat"), unit: " g" },
  ];
  return (
    <dl className={cn("grid gap-3", hideCalories ? "grid-cols-3" : "grid-cols-2 sm:grid-cols-4", className)}>
      {rows.map(({ k, label, unit }) => {
        const v = totals.values[k];
        const target = targets?.[k] ?? null;
        const pct = target ? Math.min(100, Math.round((v / target) * 100)) : null;
        return (
          <div key={k}>
            <dt className="text-xs text-fg-3">{label}</dt>
            <dd className="tabular-nums">
              <span className="font-semibold">{Math.round(v)}{unit}</span>
              {totals.incomplete[k] && <span className="ml-0.5 text-warning" title={t("nutrition.incomplete")} aria-label={t("nutrition.incomplete")}>*</span>}
              {target ? <span className="text-xs text-fg-3"> / {target}{unit}</span> : null}
              {pct !== null && (
                <span className="mt-1 block h-1.5 rounded-full bg-surface-2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
                  <span className="block h-full rounded-full bg-gold" style={{ width: `${pct}%` }} />
                </span>
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
