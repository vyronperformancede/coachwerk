"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useT } from "@/i18n/client";
import { formatNumber } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { activityFactors, activityLevels, calorieNeeds, goals, parseInput, sexes, type ActivityLevel, type Sex } from "@/lib/calculators";
import { CalculatorLayout, NumberField, ResultPanel, Segmented, Stat } from "./parts";

export function CalorieCalculator() {
  const { t, locale } = useT();
  const [sex, setSex] = useState<Sex>("female");
  const [age, setAge] = useState("");
  const [height, setHeight] = useState("");
  const [weight, setWeight] = useState("");
  const [activity, setActivity] = useState<ActivityLevel>("moderate");

  const input = { age: parseInput(age, "age"), heightCm: parseInput(height, "heightCm"), weightKg: parseInput(weight, "weightKg") };
  const result = useMemo(
    () => (input.age && input.heightCm && input.weightKg ? calorieNeeds({ sex, age: input.age, heightCm: input.heightCm, weightKg: input.weightKg, activity }) : null),
    [sex, activity, input.age, input.heightCm, input.weightKg],
  );
  const kcal = (n: number) => formatNumber(n, locale);
  const macrosHref = (goal: string, value: number) => `/rechner/makros?${new URLSearchParams({ kcal: String(value), kg: String(input.weightKg ?? ""), ziel: goal })}`;

  return (
    <CalculatorLayout
      form={
        <>
          <Segmented label={t("calculators.fields.sex")} value={sex} onChange={setSex} options={sexes.map((s) => ({ value: s, label: t(`calculators.fields.${s}`) }))} />
          <div className="grid gap-4 sm:grid-cols-3">
            <NumberField label={t("calculators.fields.age")} unit={t("calculators.units.years")} value={age} onChange={setAge} limit="age" />
            <NumberField label={t("calculators.fields.height")} unit={t("calculators.units.cm")} value={height} onChange={setHeight} limit="heightCm" />
            <NumberField label={t("calculators.fields.weight")} unit={t("calculators.units.kg")} value={weight} onChange={setWeight} limit="weightKg" />
          </div>
          <Segmented label={t("calculators.fields.activity")} value={activity} onChange={setActivity} columns="grid-cols-1 sm:grid-cols-2"
            options={activityLevels.map((a) => ({
              value: a,
              label: `${t(`calculators.activity.${a}.label` as MessageKey)} · ${formatNumber(activityFactors[a], locale, 3)}`,
              hint: t(`calculators.activity.${a}.hint` as MessageKey),
            }))} />
        </>
      }
      result={
        <ResultPanel title={t("calculators.calories.targetsTitle")} ready={!!result}>
          {result && (
            <div className="space-y-5">
              <ul className="space-y-3">
                {goals.map((g) => (
                  <li key={g} className={g === "maintain" ? "rounded-lg border border-gold/40 bg-gold/5 p-3" : "rounded-lg border border-line p-3"}>
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="font-medium text-fg">{t(`calculators.goals.${g}`)}</span>
                      <span className="text-2xl font-semibold tabular-nums text-fg">{kcal(result.targets[g])}<span className="ml-1 text-sm font-normal text-fg-2">{t("calculators.units.kcal")}</span></span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-fg-3">{t(`calculators.calories.targetHints.${g}`)}</span>
                      <Link href={macrosHref(g, result.targets[g])} className="inline-flex items-center gap-1 text-xs text-gold underline-offset-2 hover:underline">
                        {t("calculators.calories.toMacros")}<ArrowRight className="size-3" aria-hidden />
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="grid grid-cols-2 gap-4 border-t border-line pt-4">
                <Stat label={t("calculators.calories.bmr")} value={kcal(result.bmr)} unit={t("calculators.units.kcal")} hint={t("calculators.calories.bmrHint")} />
                <Stat label={t("calculators.calories.tdee")} value={kcal(result.tdee)} unit={t("calculators.units.kcal")} hint={t("calculators.calories.tdeeHint")} />
              </div>
            </div>
          )}
        </ResultPanel>
      }
    />
  );
}
