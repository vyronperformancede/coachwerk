"use client";
import { useActionState, useState } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState, type ActionState } from "@/lib/action-state";
import { kcalFromMacros, rateKey, WEEKLY_RATES } from "@/lib/nutrition/day-goals";

export interface GoalValues {
  kcal_goal: number | null; protein_goal_g: number | null; carbs_goal_g: number | null; fat_goal_g: number | null;
  rest_kcal_goal: number | null; rest_protein_goal_g: number | null; rest_carbs_goal_g: number | null; rest_fat_goal_g: number | null;
  training_weekdays: number[]; adaptive_enabled: boolean; weekly_rate_kg: number;
}

type Mode = "edit" | "readOnly" | "hidden";

/** Weekday-Auswahl als Chips (0 = Montag). */
export function WeekdayChips({ name, selected, disabled }: { name: string; selected: number[]; disabled?: boolean }) {
  const { t } = useT();
  return (
    <div className="flex flex-wrap gap-1.5">
      {Array.from({ length: 7 }, (_, i) => (
        <label key={i} className="relative">
          <input type="checkbox" name={name} value={i} defaultChecked={selected.includes(i)} disabled={disabled} className="peer sr-only" />
          <span className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg border border-line px-2 text-sm text-fg-2 peer-checked:border-gold peer-checked:bg-gold/15 peer-checked:text-fg peer-focus-visible:ring-2 peer-focus-visible:ring-gold peer-disabled:cursor-not-allowed">
            {t(`nutriGoals.weekdaysShort.d${i}` as MessageKey)}
          </span>
        </label>
      ))}
    </div>
  );
}

/**
 * Tagesziele für Trainings- und Ruhetage plus adaptives Kalorienziel.
 * Wird im Kundenbereich (eigene Ziele) und in der Kundenakte (Team) verwendet.
 */
export function GoalsEditor({
  values, action, clientId, adaptive, note, readOnly = false, adaptiveHint,
}: {
  values: GoalValues;
  action: (prev: ActionState, form: FormData) => Promise<ActionState>;
  clientId?: string;
  adaptive: Mode;
  note?: string | null;
  readOnly?: boolean;
  adaptiveHint: string;
}) {
  const { t } = useT();
  const [state, formAction, pending] = useActionState(action, initialState);
  const [macro, setMacro] = useState({ p: values.protein_goal_g, c: values.carbs_goal_g, f: values.fat_goal_g });
  const [restOpen, setRestOpen] = useState([values.rest_kcal_goal, values.rest_protein_goal_g, values.rest_carbs_goal_g, values.rest_fat_goal_g].some((v) => v !== null));
  const num = (k: keyof GoalValues, label: string, max: number, min = 0, onValue?: (v: number | null) => void) => (
    <Field label={label} optionalLabel={t("common.optional")}>
      {(p) => (
        <Input {...p} name={k} type="number" inputMode="numeric" min={min} max={max} step={1} disabled={readOnly}
          defaultValue={state.data?.[k] ?? (values[k] as number | null) ?? ""}
          onChange={onValue ? (e) => onValue(e.target.value === "" ? null : Number(e.target.value)) : undefined} />
      )}
    </Field>
  );
  const fromMacros = kcalFromMacros(macro.p, macro.c, macro.f);

  return (
    <form action={formAction} id="ziele">
      {clientId && <input type="hidden" name="clientId" value={clientId} />}
      <Card className="space-y-5 p-4">
        <FormError error={state.error} />
        {state.ok && state.message && <p role="status" className="text-sm text-success">{t(state.message as MessageKey)}</p>}
        {note && <p className="text-sm text-fg-3">{note}</p>}

        <fieldset className="space-y-3">
          <legend className="font-semibold">{t("nutriGoals.goals.trainingTitle")}</legend>
          <p className="text-sm text-fg-3">{t("nutriGoals.goals.trainingHint")}</p>
          <div className="grid grid-cols-2 gap-3">
            {num("kcal_goal", t("diary2.kcalGoal"), 10000, 500)}
            {num("protein_goal_g", t("diary2.proteinGoal"), 1000, 0, (v) => setMacro((m) => ({ ...m, p: v })))}
            {num("carbs_goal_g", t("diary2.carbsGoal"), 2000, 0, (v) => setMacro((m) => ({ ...m, c: v })))}
            {num("fat_goal_g", t("diary2.fatGoal"), 1000, 0, (v) => setMacro((m) => ({ ...m, f: v })))}
          </div>
          {fromMacros !== null && <p className="text-xs text-fg-3" data-testid="kcal-from-macros">{t("nutriGoals.goals.fromMacros", { kcal: fromMacros })}</p>}
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">{t("nutriGoals.goals.weekdays")}</legend>
          <WeekdayChips name="training_weekdays" selected={values.training_weekdays} disabled={readOnly} />
          <p className="text-xs text-fg-3">{t("nutriGoals.goals.weekdaysHint")}</p>
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="sr-only">{t("nutriGoals.goals.restTitle")}</legend>
          <button type="button" onClick={() => setRestOpen((o) => !o)} aria-expanded={restOpen}
            className="flex min-h-11 w-full items-center justify-between text-left font-semibold">
            {t("nutriGoals.goals.restTitle")}<span aria-hidden className="text-fg-3">{restOpen ? "−" : "+"}</span>
          </button>
          <div hidden={!restOpen} className="space-y-3">
            <p className="text-sm text-fg-3">{t("nutriGoals.goals.restHint")}</p>
            <div className="grid grid-cols-2 gap-3">
              {num("rest_kcal_goal", t("diary2.kcalGoal"), 10000, 500)}
              {num("rest_protein_goal_g", t("diary2.proteinGoal"), 1000)}
              {num("rest_carbs_goal_g", t("diary2.carbsGoal"), 2000)}
              {num("rest_fat_goal_g", t("diary2.fatGoal"), 1000)}
            </div>
          </div>
        </fieldset>

        {adaptive !== "hidden" && (
          <fieldset className="space-y-2 border-t border-line pt-4">
            <legend className="sr-only">{t("nutriGoals.adaptive.title")}</legend>
            <h3 className="font-semibold">{t("nutriGoals.adaptive.title")}</h3>
            <p className="text-sm text-fg-3">{adaptiveHint}</p>
            {adaptive === "edit" ? (
              <>
                <Checkbox name="adaptive_enabled" label={t("nutriGoals.adaptive.enable")} defaultChecked={values.adaptive_enabled} disabled={readOnly} />
                <Field label={t("nutriGoals.adaptive.rate")}>
                  {(p) => (
                    <Select {...p} name="weekly_rate_kg" defaultValue={String(values.weekly_rate_kg)} disabled={readOnly}>
                      {WEEKLY_RATES.map((r) => <option key={r} value={r}>{t(`nutriGoals.adaptive.rates.${rateKey(r)}` as MessageKey)}</option>)}
                    </Select>
                  )}
                </Field>
                <p className="text-xs text-fg-3">{t("nutriGoals.adaptive.requirements")}</p>
              </>
            ) : (
              <p className="text-sm">{t(`nutriGoals.adaptive.rates.${rateKey(values.weekly_rate_kg)}` as MessageKey)}</p>
            )}
          </fieldset>
        )}
        {adaptive !== "edit" && (
          <>
            <input type="hidden" name="weekly_rate_kg" value={values.weekly_rate_kg} />
            {values.adaptive_enabled && <input type="hidden" name="adaptive_enabled" value="on" />}
          </>
        )}
        {!readOnly && <Button type="submit" loading={pending}>{t("diary2.saveGoals")}</Button>}
      </Card>
    </form>
  );
}
