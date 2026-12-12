"use client";
import { useMemo, useState } from "react";
import { useT } from "@/i18n/client";
import { formatNumber } from "@/i18n/format";
import { goals, macroDefaults, macroSplit, parseInput, type Goal } from "@/lib/calculators";
import { CalculatorLayout, NumberField, ResultPanel, Segmented } from "./parts";

const MACROS = [
  { key: "protein", bar: "bg-gold" },
  { key: "carbs", bar: "bg-gold/55" },
  { key: "fat", bar: "bg-gold/25" },
] as const;

/** Makrorechner; Startwerte können aus dem Kalorienrechner übergeben werden (?kcal=&kg=&ziel=). */
export function MacroCalculator({ initial }: { initial: { kcal?: string; kg?: string; goal?: Goal } }) {
  const { t, locale } = useT();
  const startGoal = initial.goal ?? "maintain";
  const [goal, setGoal] = useState<Goal>(startGoal);
  const [kcal, setKcal] = useState(initial.kcal ?? "");
  const [weight, setWeight] = useState(initial.kg ?? "");
  const [protein, setProtein] = useState(String(macroDefaults[startGoal].proteinPerKg));
  const [fat, setFat] = useState(String(macroDefaults[startGoal].fatPercent));

  const chooseGoal = (g: Goal) => {
    setGoal(g);
    setProtein(String(macroDefaults[g].proteinPerKg));
    setFat(String(macroDefaults[g].fatPercent));
  };
  const v = { kcal: parseInput(kcal, "kcal"), weightKg: parseInput(weight, "weightKg"), proteinPerKg: parseInput(protein, "proteinPerKg"), fatPercent: parseInput(fat, "fatPercent") };
  const result = useMemo(
    () => (v.kcal && v.weightKg && v.proteinPerKg && v.fatPercent ? macroSplit({ kcal: v.kcal, weightKg: v.weightKg, proteinPerKg: v.proteinPerKg, fatPercent: v.fatPercent }) : null),
    [v.kcal, v.weightKg, v.proteinPerKg, v.fatPercent],
  );
  const isDefault = protein === String(macroDefaults[goal].proteinPerKg) && fat === String(macroDefaults[goal].fatPercent);

  return (
    <CalculatorLayout
      form={
        <>
          <Segmented label={t("calculators.fields.goal")} value={goal} onChange={chooseGoal} columns="grid-cols-1 sm:grid-cols-3"
            options={goals.map((g) => ({ value: g, label: t(`calculators.goals.${g}`) }))} />
          <div className="grid gap-4 sm:grid-cols-2">
            <NumberField label={t("calculators.fields.kcal")} unit={t("calculators.units.kcal")} value={kcal} onChange={setKcal} limit="kcal" hint={t("calculators.hints.kcal")} />
            <NumberField label={t("calculators.fields.weight")} unit={t("calculators.units.kg")} value={weight} onChange={setWeight} limit="weightKg" />
            <NumberField label={t("calculators.fields.proteinPerKg")} unit={t("calculators.units.gPerKg")} value={protein} onChange={setProtein} limit="proteinPerKg" hint={t("calculators.hints.protein")} />
            <NumberField label={t("calculators.fields.fatPercent")} unit="%" value={fat} onChange={setFat} limit="fatPercent" />
          </div>
          {!isDefault && (
            <button type="button" onClick={() => chooseGoal(goal)} className="text-sm text-gold underline underline-offset-2 hover:text-gold-light">{t("calculators.macros.reset")}</button>
          )}
        </>
      }
      result={
        <ResultPanel title={t("calculators.macros.resultTitle")} ready={!!result}>
          {result && (
            <div className="space-y-4">
              <div className="flex h-3 overflow-hidden rounded-full bg-bg-2" aria-hidden>
                {MACROS.map((m) => <div key={m.key} className={m.bar} style={{ width: `${result.percent[m.key]}%` }} />)}
              </div>
              <ul className="space-y-3">
                {MACROS.map((m) => (
                  <li key={m.key} className="flex items-center justify-between gap-3 rounded-lg border border-line p-3">
                    <span className="flex items-center gap-2">
                      <span className={`size-3 rounded-full ${m.bar}`} aria-hidden />
                      <span>
                        <span className="block font-medium text-fg">{t(`calculators.macros.${m.key}`)}</span>
                        <span className="block text-xs text-fg-3">{t("calculators.macros.share", { value: formatNumber(result.percent[m.key], locale) })}</span>
                      </span>
                    </span>
                    <span className="text-2xl font-semibold tabular-nums text-fg">{formatNumber(result[m.key], locale)}<span className="ml-1 text-sm font-normal text-fg-2">{t("calculators.units.g")}</span></span>
                  </li>
                ))}
              </ul>
              {result.carbsCapped && <p role="alert" className="text-sm text-warning">{t("calculators.macros.capped")}</p>}
            </div>
          )}
        </ResultPanel>
      }
    />
  );
}
