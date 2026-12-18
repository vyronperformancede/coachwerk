"use client";
import { useActionState, useEffect, useState } from "react";
import { cn } from "@/components/ui/cn";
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

type MacroUnit = "g" | "pct";
const UNIT_KEY = "cw-macro-unit";
const KCAL_PER_G = { p: 4, c: 4, f: 9 } as const;
type MacroK = keyof typeof KCAL_PER_G;

/**
 * Makrofeld, umschaltbar zwischen Gramm und Prozent der Kalorien. Gespeichert wird immer in Gramm
 * (verstecktes Feld im Prozent-Modus); darunter steht jeweils die andere Einheit.
 */
function MacroField({ name, macro, label, grams, kcal, unit, readOnly, onGrams }: {
  name: string; macro: MacroK; label: string; grams: number | null; kcal: number | null; unit: MacroUnit; readOnly: boolean;
  onGrams: (g: number | null) => void;
}) {
  const { t, locale } = useT();
  const pctOf = (g: number | null) => (g == null || !kcal ? null : Math.round(((g * KCAL_PER_G[macro]) / kcal) * 1000) / 10);
  // Während der Eingabe zählt der getippte Text, sonst der aus den Gramm berechnete Prozentwert
  const [editing, setEditing] = useState<string | null>(null);
  const pctMode = unit === "pct" && !!kcal;
  const nf1 = (n: number) => new Intl.NumberFormat(locale === "en" ? "en-GB" : locale, { maximumFractionDigits: 1 }).format(n);
  const pct = pctOf(grams);
  return (
    <Field label={pctMode ? `${label.replace(/\s*\(g\)/, "")} (%)` : label} optionalLabel={t("common.optional")}>
      {(p) => (
        <div>
          {pctMode ? (
            <>
              <Input {...p} type="number" inputMode="decimal" min={0} max={100} step={0.1} disabled={readOnly} value={editing ?? String(pctOf(grams) ?? "")} data-testid={`macro-pct-${macro}`}
                onBlur={() => setEditing(null)}
                onChange={(e) => {
                  setEditing(e.target.value);
                  const v = e.target.value === "" ? null : Number(e.target.value);
                  onGrams(v == null || !Number.isFinite(v) ? null : Math.round((kcal * v) / 100 / KCAL_PER_G[macro]));
                }} />
              <input type="hidden" name={name} value={grams ?? ""} />
            </>
          ) : (
            <Input {...p} name={name} type="number" inputMode="numeric" min={0} max={macro === "c" ? 2000 : 1000} step={1} disabled={readOnly} value={grams ?? ""}
              data-testid={`macro-g-${macro}`} onChange={(e) => onGrams(e.target.value === "" ? null : Number(e.target.value))} />
          )}
          <p className="mt-1 text-xs tabular-nums text-fg-3" data-testid={`macro-other-${macro}`}>
            {pctMode ? (grams != null ? `${grams} g` : "\u00a0") : pct != null ? `${nf1(pct)} %` : "\u00a0"}
          </p>
        </div>
      )}
    </Field>
  );
}

/** Schalter Gramm/Prozent für die Makroziele (Auswahl bleibt im Browser). */
function MacroUnitToggle({ unit, onChange }: { unit: MacroUnit; onChange: (u: MacroUnit) => void }) {
  const { t } = useT();
  return (
    <div role="group" aria-label={t("smart.nutrition.macroUnit.label")} className="inline-flex rounded-lg bg-surface-2 p-0.5 text-sm" data-testid="macro-unit">
      {(["pct", "g"] as const).map((u) => (
        <button key={u} type="button" aria-pressed={unit === u} onClick={() => onChange(u)} data-testid={`macro-unit-${u}`}
          className={cn("min-h-10 min-w-24 rounded-md px-3 font-medium", unit === u ? "bg-gold text-black" : "text-fg-2 hover:text-fg")}>
          {t(u === "g" ? "smart.nutrition.macroUnit.grams" : "smart.nutrition.macroUnit.percent")}
        </button>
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
  const n = (v: unknown) => (v === "" || v == null ? null : Number(v));
  const init = (k: keyof GoalValues) => n(state.data?.[k] ?? values[k]);
  const [macro, setMacro] = useState({ p: init("protein_goal_g"), c: init("carbs_goal_g"), f: init("fat_goal_g") });
  const [restMacro, setRestMacro] = useState({ p: init("rest_protein_goal_g"), c: init("rest_carbs_goal_g"), f: init("rest_fat_goal_g") });
  const [kcal, setKcal] = useState({ training: init("kcal_goal"), rest: init("rest_kcal_goal") });
  const [unit, setUnit] = useState<MacroUnit>("g");
  // eslint-disable-next-line react-hooks/set-state-in-effect -- einmaliges Laden aus localStorage nach dem Mounten
  useEffect(() => { if (localStorage.getItem(UNIT_KEY) === "pct") setUnit("pct"); }, []);
  const pickUnit = (u: MacroUnit) => { setUnit(u); localStorage.setItem(UNIT_KEY, u); };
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
          <div className="flex flex-wrap items-center justify-between gap-2">
            <legend className="font-semibold">{t("nutriGoals.goals.trainingTitle")}</legend>
            {!readOnly && <MacroUnitToggle unit={unit} onChange={pickUnit} />}
          </div>
          <p className="text-sm text-fg-3">{t("nutriGoals.goals.trainingHint")}</p>
          <div className="grid grid-cols-2 gap-3">
            {num("kcal_goal", t("diary2.kcalGoal"), 10000, 500, (v) => setKcal((k) => ({ ...k, training: v })))}
            <MacroField name="protein_goal_g" macro="p" label={t("diary2.proteinGoal")} grams={macro.p} kcal={kcal.training} unit={unit} readOnly={readOnly} onGrams={(v) => setMacro((m) => ({ ...m, p: v }))} />
            <MacroField name="carbs_goal_g" macro="c" label={t("diary2.carbsGoal")} grams={macro.c} kcal={kcal.training} unit={unit} readOnly={readOnly} onGrams={(v) => setMacro((m) => ({ ...m, c: v }))} />
            <MacroField name="fat_goal_g" macro="f" label={t("diary2.fatGoal")} grams={macro.f} kcal={kcal.training} unit={unit} readOnly={readOnly} onGrams={(v) => setMacro((m) => ({ ...m, f: v }))} />
          </div>
          {unit === "pct" && !kcal.training && <p className="text-xs text-fg-3">{t("smart.nutrition.macroUnit.needKcal")}</p>}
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
              {num("rest_kcal_goal", t("diary2.kcalGoal"), 10000, 500, (v) => setKcal((k) => ({ ...k, rest: v })))}
              <MacroField name="rest_protein_goal_g" macro="p" label={t("diary2.proteinGoal")} grams={restMacro.p} kcal={kcal.rest} unit={unit} readOnly={readOnly} onGrams={(v) => setRestMacro((m) => ({ ...m, p: v }))} />
              <MacroField name="rest_carbs_goal_g" macro="c" label={t("diary2.carbsGoal")} grams={restMacro.c} kcal={kcal.rest} unit={unit} readOnly={readOnly} onGrams={(v) => setRestMacro((m) => ({ ...m, c: v }))} />
              <MacroField name="rest_fat_goal_g" macro="f" label={t("diary2.fatGoal")} grams={restMacro.f} kcal={kcal.rest} unit={unit} readOnly={readOnly} onGrams={(v) => setRestMacro((m) => ({ ...m, f: v }))} />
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
