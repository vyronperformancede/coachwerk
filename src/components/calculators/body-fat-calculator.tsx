"use client";
import { useMemo, useState } from "react";
import { useT } from "@/i18n/client";
import { formatNumber } from "@/i18n/format";
import { bodyFatCategories, bodyFatCategoryFloors, bodyFatNavy, parseInput, sexes, type Sex } from "@/lib/calculators";
import { cn } from "@/components/ui/cn";
import { CalculatorLayout, NumberField, ResultPanel, Segmented, Stat } from "./parts";

export function BodyFatCalculator() {
  const { t, locale } = useT();
  const [sex, setSex] = useState<Sex>("female");
  const [height, setHeight] = useState("");
  const [neck, setNeck] = useState("");
  const [waist, setWaist] = useState("");
  const [hip, setHip] = useState("");
  const [weight, setWeight] = useState("");

  const v = {
    heightCm: parseInput(height, "heightCm"), neckCm: parseInput(neck, "neckCm"), waistCm: parseInput(waist, "waistCm"),
    hipCm: parseInput(hip, "hipCm"), weightKg: parseInput(weight, "weightKg"),
  };
  const complete = !!(v.heightCm && v.neckCm && v.waistCm && (sex === "male" || v.hipCm));
  const result = useMemo(
    () => (complete ? bodyFatNavy({ sex, heightCm: v.heightCm!, neckCm: v.neckCm!, waistCm: v.waistCm!, hipCm: v.hipCm, weightKg: v.weightKg }) : null),
    [complete, sex, v.heightCm, v.neckCm, v.waistCm, v.hipCm, v.weightKg],
  );
  const floors = bodyFatCategoryFloors[sex];

  return (
    <CalculatorLayout
      form={
        <>
          <Segmented label={t("calculators.fields.sex")} value={sex} onChange={setSex} options={sexes.map((s) => ({ value: s, label: t(`calculators.fields.${s}`) }))} />
          <div className="grid gap-4 sm:grid-cols-2">
            <NumberField label={t("calculators.fields.height")} unit={t("calculators.units.cm")} value={height} onChange={setHeight} limit="heightCm" />
            <NumberField label={t("calculators.fields.neck")} unit={t("calculators.units.cm")} value={neck} onChange={setNeck} limit="neckCm" hint={t("calculators.hints.neck")} />
            <NumberField label={t("calculators.fields.waist")} unit={t("calculators.units.cm")} value={waist} onChange={setWaist} limit="waistCm" hint={t("calculators.hints.waist")} />
            {sex === "female" && (
              <NumberField label={t("calculators.fields.hip")} unit={t("calculators.units.cm")} value={hip} onChange={setHip} limit="hipCm" hint={t("calculators.hints.hip")} />
            )}
            <NumberField label={t("calculators.fields.weight")} unit={t("calculators.units.kg")} value={weight} onChange={setWeight} limit="weightKg" optional hint={t("calculators.hints.weightBodyFat")} />
          </div>
        </>
      }
      result={
        <ResultPanel title={t("calculators.bodyFat.resultTitle")} ready={complete}>
          {complete && !result && <p role="alert" className="text-sm text-warning">{t("calculators.bodyFat.invalidCombo")}</p>}
          {result && (
            <div className="space-y-4">
              <Stat big label={t("calculators.bodyFat.category") + ": " + t(`calculators.bodyFat.categories.${result.category}`)} value={formatNumber(result.percent, locale, 1)} unit="%" />
              <ol className="space-y-1 text-sm" aria-label={t("calculators.bodyFat.category")}>
                {bodyFatCategories.map((c, i) => {
                  const next = bodyFatCategories[i + 1];
                  const range = i === 0 ? `< ${floors[next]}` : next ? `${floors[c]}–${floors[next] - 1}` : `≥ ${floors[c]}`;
                  return (
                    <li key={c} aria-current={c === result.category ? "true" : undefined}
                      className={cn("flex items-center justify-between rounded-md border px-3 py-1.5", c === result.category ? "border-gold bg-gold/15 font-medium text-fg" : "border-transparent text-fg-3")}>
                      <span>{t(`calculators.bodyFat.categories.${c}`)}</span>
                      <span className="tabular-nums">{range} %</span>
                    </li>
                  );
                })}
              </ol>
              {result.fatMassKg != null && result.leanMassKg != null && (
                <div className="grid grid-cols-2 gap-4 border-t border-line pt-4">
                  <Stat label={t("calculators.bodyFat.fatMass")} value={formatNumber(result.fatMassKg, locale, 1)} unit={t("calculators.units.kg")} />
                  <Stat label={t("calculators.bodyFat.leanMass")} value={formatNumber(result.leanMassKg, locale, 1)} unit={t("calculators.units.kg")} />
                </div>
              )}
              <p className="text-xs text-fg-3">{t("calculators.bodyFat.scaleNote")}</p>
            </div>
          )}
        </ResultPanel>
      }
    />
  );
}
