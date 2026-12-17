"use client";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { EQUIPMENTS, MEASURES, MUSCLES } from "@/lib/validation/training";
import { saveExerciseAction } from "../actions";

export interface ExerciseFormValues {
  id?: string;
  name_de: string;
  name_en: string | null;
  name_tr?: string | null;
  primary_muscle: string;
  secondary_muscles: string[];
  equipment: string;
  difficulty: number;
  measure: string;
  is_unilateral: boolean;
  description: string | null;
  instructions: string[];
  common_mistakes: string[];
  tags: string[];
  video_url: string | null;
}

export function ExerciseForm({ values }: { values?: ExerciseFormValues }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveExerciseAction, initialState);
  const keep = useKeepForm(action, state);
  const fe = (k: string) => (state.fieldErrors?.[k] ? t(state.fieldErrors[k] as MessageKey) : undefined);
  return (
    <form {...keep}>
      {values?.id && <input type="hidden" name="id" value={values.id} />}
      <Card className="space-y-4 p-4 sm:p-6">
        <FormError error={state.error} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("training.nameDe")} error={fe("name_de")}>
            {(p) => <Input {...p} name="name_de" required minLength={2} maxLength={120} defaultValue={values?.name_de} />}
          </Field>
          <Field label={t("training.nameEn")} optionalLabel={t("common.optional")} error={fe("name_en")}>
            {(p) => <Input {...p} name="name_en" maxLength={120} defaultValue={values?.name_en ?? ""} />}
          </Field>
          <Field label={t("training.nameTr")} optionalLabel={t("common.optional")} error={fe("name_tr")}>
            {(p) => <Input {...p} name="name_tr" maxLength={120} defaultValue={values?.name_tr ?? ""} />}
          </Field>
          <Field label={t("training.muscle")} error={fe("primary_muscle")}>
            {(p) => (
              <Select {...p} name="primary_muscle" defaultValue={values?.primary_muscle ?? "chest"}>
                {MUSCLES.map((m) => <option key={m} value={m}>{t(`training.muscles.${m}` as MessageKey)}</option>)}
              </Select>
            )}
          </Field>
          <Field label={t("training.equipment")} error={fe("equipment")}>
            {(p) => (
              <Select {...p} name="equipment" defaultValue={values?.equipment ?? "dumbbell"}>
                {EQUIPMENTS.map((m) => <option key={m} value={m}>{t(`training.equipments.${m}` as MessageKey)}</option>)}
              </Select>
            )}
          </Field>
          <Field label={t("training.difficulty")}>
            {(p) => (
              <Select {...p} name="difficulty" defaultValue={String(values?.difficulty ?? 2)}>
                {["1", "2", "3"].map((d) => <option key={d} value={d}>{t(`training.difficulties.${d}` as MessageKey)}</option>)}
              </Select>
            )}
          </Field>
          <Field label={t("training.measure")}>
            {(p) => (
              <Select {...p} name="measure" defaultValue={values?.measure ?? "reps_weight"}>
                {MEASURES.map((m) => <option key={m} value={m}>{t(`training.measures.${m}` as MessageKey)}</option>)}
              </Select>
            )}
          </Field>
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-fg">{t("training.secondaryMuscles")}</legend>
          <div className="flex flex-wrap gap-2">
            {MUSCLES.map((m) => (
              <label key={m} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-line px-3 text-sm text-fg-2 has-[:checked]:border-gold has-[:checked]:text-fg">
                <input type="checkbox" name="secondary_muscles" value={m} defaultChecked={values?.secondary_muscles.includes(m)} className="accent-[var(--cw-accent)]" />
                {t(`training.muscles.${m}` as MessageKey)}
              </label>
            ))}
          </div>
        </fieldset>
        <Checkbox name="is_unilateral" label={t("training.unilateral")} defaultChecked={values?.is_unilateral} />
        <Field label={t("training.description")} optionalLabel={t("common.optional")}>
          {(p) => <Textarea {...p} name="description" maxLength={4000} defaultValue={values?.description ?? ""} />}
        </Field>
        <Field label={t("training.instructions")} hint={t("training.instructionsHint")}>
          {(p) => <Textarea {...p} name="instructions" rows={5} maxLength={8000} defaultValue={values?.instructions.join("\n")} />}
        </Field>
        <Field label={t("training.mistakes")} hint={t("training.mistakesHint")}>
          {(p) => <Textarea {...p} name="common_mistakes" rows={4} maxLength={8000} defaultValue={values?.common_mistakes.join("\n")} />}
        </Field>
        <Field label={t("training.tags")} hint={t("training.tagsHint")}>
          {(p) => <Input {...p} name="tags" maxLength={400} defaultValue={values?.tags.join(", ")} />}
        </Field>
        <Field label={t("training.videoUrl")} hint={t("training.videoHint")} error={fe("video_url")}>
          {(p) => <Input {...p} name="video_url" type="url" inputMode="url" pattern="https://.*" maxLength={500} defaultValue={values?.video_url ?? ""} placeholder="https://" />}
        </Field>
        <div className="flex justify-end">
          <Button type="submit" loading={pending}>{t("common.save")}</Button>
        </div>
      </Card>
    </form>
  );
}
