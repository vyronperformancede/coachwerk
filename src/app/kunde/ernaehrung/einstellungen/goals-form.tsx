"use client";
import { useActionState } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { saveNutritionGoalsAction } from "../actions";

type Goals = { kcal_goal: number | null; protein_goal_g: number | null; carbs_goal_g: number | null; fat_goal_g: number | null };

/** Eigene Tagesziele (Kalorien und Makros). Ein Ernährungsplan mit Zielwerten hat Vorrang. */
export function GoalsForm({ values, planActive }: { values: Goals; planActive: boolean }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveNutritionGoalsAction, initialState);
  const n = (k: keyof Goals, label: string, max: number, min = 0) => (
    <Field label={label} optionalLabel={t("common.optional")}>
      {(p) => <Input {...p} name={k} type="number" inputMode="numeric" min={min} max={max} step={1} defaultValue={state.data?.[k] ?? values[k] ?? ""} />}
    </Field>
  );
  return (
    <form action={action} id="ziele">
      <Card className="space-y-4 p-4">
        <div>
          <h2 className="font-semibold">{t("diary2.goalsTitle")}</h2>
          <p className="text-sm text-fg-3">{planActive ? t("diary2.goalsFromPlan") : t("diary2.goalsHint")}</p>
        </div>
        <FormError error={state.error} />
        {state.ok && state.message && <p role="status" className="text-sm text-success">{t(state.message as MessageKey)}</p>}
        <div className="grid grid-cols-2 gap-3">
          {n("kcal_goal", t("diary2.kcalGoal"), 10000, 500)}
          {n("protein_goal_g", t("diary2.proteinGoal"), 1000)}
          {n("carbs_goal_g", t("diary2.carbsGoal"), 2000)}
          {n("fat_goal_g", t("diary2.fatGoal"), 1000)}
        </div>
        <Button type="submit" loading={pending}>{t("diary2.saveGoals")}</Button>
      </Card>
    </form>
  );
}
