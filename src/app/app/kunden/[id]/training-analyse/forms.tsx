"use client";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { Alert } from "@/components/ui/feedback";
import { initialState } from "@/lib/action-state";
import { PROGRESSION_METHODS, type ProgressionRule } from "@/lib/training/analytics";
import { decideAdjustmentAction, saveProgressionRuleAction } from "./actions";

export function RuleForm({ clientId, rule }: { clientId: string; rule: ProgressionRule & { scope: string } }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveProgressionRuleAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="space-y-3">
      <input type="hidden" name="clientId" value={clientId} />
      <FormError error={state.error} />
      {state.ok && state.message && <Alert tone="success">{t(state.message as MessageKey)}</Alert>}
      <Field label={t("autoreg.method")} hint={t("autoreg.methodHint")}>
        {(p) => (
          <Select {...p} name="method" defaultValue={rule.method}>
            {PROGRESSION_METHODS.map((m) => <option key={m} value={m}>{t(`autoreg.methods.${m}` as MessageKey)}</option>)}
          </Select>
        )}
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("autoreg.increment")}>{(p) => <Input {...p} name="increment_kg" type="number" step="0.25" min="0.25" max="20" defaultValue={rule.incrementKg} required />}</Field>
        <Field label={t("autoreg.repStep")}>{(p) => <Input {...p} name="rep_step" type="number" min="1" max="5" defaultValue={rule.repStep} required />}</Field>
        <Field label={t("autoreg.plateauSessions")}>{(p) => <Input {...p} name="plateau_sessions" type="number" min="2" max="12" defaultValue={rule.plateauSessions} required />}</Field>
        <Field label={t("autoreg.deloadPercent")}>{(p) => <Input {...p} name="deload_percent" type="number" min="5" max="40" defaultValue={rule.deloadPercent} required />}</Field>
      </div>
      <fieldset className="space-y-1 text-sm text-fg-2">
        <legend className="mb-1 font-medium text-fg">{t("autoreg.saveFor")}</legend>
        <label className="flex min-h-11 items-center gap-2"><input type="radio" name="scope" value="client" defaultChecked className="accent-[var(--cw-accent)]" />{t("autoreg.saveClient")}</label>
        <label className="flex min-h-11 items-center gap-2"><input type="radio" name="scope" value="org" className="accent-[var(--cw-accent)]" />{t("autoreg.saveOrg")}</label>
      </fieldset>
      <Button type="submit" size="sm" loading={pending}>{t("common.save")}</Button>
    </form>
  );
}

export function AdjustmentForm(props: {
  clientId: string; workoutExerciseId: string; kind: string; method: string; reason: string;
  weight: number | null; repsMin: number | null; repsMax: number | null;
}) {
  const { t } = useT();
  const [state, action, pending] = useActionState(decideAdjustmentAction, initialState);
  const keep = useKeepForm(action, state);
  if (state.ok && state.message) return <Alert tone="success">{t(state.message as MessageKey)}</Alert>;
  return (
    <form {...keep} className="space-y-3 rounded-lg border border-line p-3">
      {(["clientId", "workoutExerciseId", "kind", "method", "reason"] as const).map((k) => (
        <input key={k} type="hidden" name={k} value={props[k]} />
      ))}
      <FormError error={state.error} />
      <p className="text-sm font-medium">{t("autoreg.proposal")}</p>
      <div className="grid grid-cols-3 gap-2">
        <Field label={t("autoreg.weight")}>{(p) => <Input {...p} name="weight" type="number" step="0.5" min="0" defaultValue={props.weight ?? ""} />}</Field>
        <Field label={t("autoreg.repsMin")}>{(p) => <Input {...p} name="reps_min" type="number" min="0" max="200" defaultValue={props.repsMin ?? ""} />}</Field>
        <Field label={t("autoreg.repsMax")}>{(p) => <Input {...p} name="reps_max" type="number" min="0" max="200" defaultValue={props.repsMax ?? ""} />}</Field>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" name="decision" value="applied" size="sm" loading={pending}>{t("autoreg.apply")}</Button>
        <Button type="submit" name="decision" value="rejected" size="sm" variant="ghost" disabled={pending}>{t("autoreg.reject")}</Button>
      </div>
    </form>
  );
}
