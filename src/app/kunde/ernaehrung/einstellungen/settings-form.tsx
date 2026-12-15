"use client";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox, Field, Textarea } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { saveNutritionSettingsAction } from "../actions";

export function SettingsForm({ values }: { values: { hide_calories: boolean; hide_body_weight: boolean; preferences: string; allergies: string } }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveNutritionSettingsAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep}>
      <Card className="space-y-4 p-4">
        <FormError error={state.error} />
        {state.ok && state.message && <p role="status" className="text-sm text-success">{t(state.message as MessageKey)}</p>}
        <Checkbox name="hide_calories" label={t("diary.hideCalories")} defaultChecked={values.hide_calories} />
        <Checkbox name="hide_body_weight" label={t("diary.hideBodyWeight")} defaultChecked={values.hide_body_weight} />
        <Field label={t("diary.preferences")} hint={t("diary.preferencesHint")} optionalLabel={t("common.optional")}>
          {(p) => <Textarea {...p} name="preferences" maxLength={2000} defaultValue={values.preferences} />}
        </Field>
        <Field label={t("diary.allergies")} hint={t("diary.allergiesHint")} optionalLabel={t("common.optional")}
          error={state.fieldErrors?.allergies ? t(state.fieldErrors.allergies as MessageKey) : undefined}>
          {(p) => <Textarea {...p} name="allergies" maxLength={2000} defaultValue={values.allergies} />}
        </Field>
        <Checkbox name="allergies_consent" label={t("diary.allergiesConsent")} defaultChecked={!!values.allergies} />
        <Button type="submit" loading={pending}>{t("common.save")}</Button>
      </Card>
    </form>
  );
}
