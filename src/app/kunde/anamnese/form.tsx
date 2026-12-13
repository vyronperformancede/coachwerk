"use client";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState, useState } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import type { AnamnesisRow } from "@/components/clients/anamnesis-view";
import { saveAnamnesisAction } from "./actions";

const EXPERIENCE = ["none", "beginner", "intermediate", "advanced"] as const;
const FACILITIES = ["gym", "home", "outdoor", "studio", "other"] as const;

export function AnamnesisForm({ initial, askRestrictions }: { initial: AnamnesisRow | null; askRestrictions: boolean }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveAnamnesisAction, initialState);
  const keep = useKeepForm(action, state);
  const [restrictions, setRestrictions] = useState(initial?.restrictions ?? "");
  return (
    <form {...keep} className="space-y-5">
      <FormError error={state.error} />
      <Field label={t("anamnesis.goals")} hint={t("anamnesis.goalsHint")}>{(p) => <Textarea {...p} name="goals" required maxLength={2000} defaultValue={initial?.goals ?? ""} />}</Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("anamnesis.experience")}>{(p) => (
          <Select {...p} name="experience" required defaultValue={initial?.experience ?? "beginner"}>
            {EXPERIENCE.map((e) => <option key={e} value={e}>{t(`anamnesis.experiences.${e}` as MessageKey)}</option>)}
          </Select>
        )}</Field>
        <Field label={t("anamnesis.trainingDays")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="training_days" type="number" min={0} max={7} inputMode="numeric" defaultValue={initial?.training_days ?? ""} />}</Field>
      </div>
      <Field label={t("anamnesis.availableTimes")} optionalLabel={t("common.optional")} hint={t("anamnesis.availableTimesHint")}>{(p) => <Input {...p} name="available_times" maxLength={500} defaultValue={initial?.available_times ?? ""} />}</Field>
      <fieldset className="space-y-1">
        <legend className="text-sm font-medium">{t("anamnesis.facilities")}</legend>
        <div className="grid gap-x-4 sm:grid-cols-2">
          {FACILITIES.map((f) => <Checkbox key={f} name="facilities" value={f} defaultChecked={initial?.facilities.includes(f)} label={t(`anamnesis.facilityOptions.${f}` as MessageKey)} />)}
        </div>
      </fieldset>
      <Field label={t("anamnesis.equipment")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="equipment" maxLength={1000} defaultValue={initial?.equipment ?? ""} />}</Field>
      <Field label={t("anamnesis.nutrition")} optionalLabel={t("common.optional")} hint={t("anamnesis.nutritionHint")}>{(p) => <Textarea {...p} name="nutrition_preferences" maxLength={1000} defaultValue={initial?.nutrition_preferences ?? ""} />}</Field>
      {askRestrictions && (
        <fieldset className="space-y-2 rounded-lg border border-line p-4">
          <legend className="px-1 text-sm font-medium">{t("anamnesis.restrictionsTitle")}</legend>
          <p className="text-xs text-fg-3">{t("anamnesis.restrictionsInfo")}</p>
          <Field label={t("anamnesis.restrictions")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="restrictions" maxLength={2000} value={restrictions} onChange={(e) => setRestrictions(e.target.value)} />}</Field>
          {restrictions.trim() !== "" && <Checkbox name="health_consent" required defaultChecked={Boolean(initial?.health_consent_at)} label={t("anamnesis.consentLabel")} />}
          <p className="text-xs text-fg-3">{t("anamnesis.withdrawHint")}</p>
        </fieldset>
      )}
      <Button type="submit" loading={pending}>{t("anamnesis.submit")}</Button>
    </form>
  );
}
