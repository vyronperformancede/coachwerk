"use client";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { Alert } from "@/components/ui/feedback";
import { initialState } from "@/lib/action-state";
import { PRESET_TESTS, TEST_CATEGORIES, UNITS, type AssessmentTest } from "@/lib/assessments";
import { saveAssessmentTemplateAction } from "./actions";

export function AssessmentTemplateForm({ template }: { template?: { id: string; name: string; description: string | null; tests: AssessmentTest[] } }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveAssessmentTemplateAction, initialState);
  const keep = useKeepForm(action, state);
  const chosen = new Set(template?.tests.map((x) => x.key) ?? ["pushups", "plank", "sit_reach", "single_leg_stand"]);
  const custom = template?.tests.filter((x) => x.category === "custom") ?? [];
  return (
    <form {...keep} className="space-y-4">
      <input type="hidden" name="id" value={template?.id ?? ""} />
      <input type="hidden" name="existing" value={JSON.stringify(custom)} />
      <FormError error={state.error} />
      {state.ok && state.message && <Alert tone="success">{t(state.message as MessageKey)}</Alert>}
      <Field label={t("assessments.templateName")}>{(p) => <Input {...p} name="name" required maxLength={120} defaultValue={template?.name ?? t("assessments.defaultName")} />}</Field>
      <Field label={t("assessments.description")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="description" maxLength={2000} defaultValue={template?.description ?? ""} />}</Field>
      {TEST_CATEGORIES.filter((c) => c !== "custom").map((cat) => (
        <fieldset key={cat}>
          <legend className="text-sm font-medium">{t(`assessments.categories.${cat}` as MessageKey)}</legend>
          <div className="grid gap-x-4 sm:grid-cols-2">
            {PRESET_TESTS.filter((p) => p.category === cat).map((p) => (
              <Checkbox key={p.key} name="presets" value={p.key} defaultChecked={chosen.has(p.key)}
                label={`${t(`assessments.presets.${p.key}.label` as MessageKey)} (${t(`assessments.units.${p.unit}` as MessageKey)})`} />
            ))}
          </div>
        </fieldset>
      ))}
      {custom.length > 0 && (
        <fieldset>
          <legend className="text-sm font-medium">{t("assessments.categories.custom")}</legend>
          {custom.map((c) => <Checkbox key={c.key} name="keep" value={c.key} defaultChecked label={`${c.label} (${t(`assessments.units.${c.unit}` as MessageKey)})`} />)}
        </fieldset>
      )}
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{t("assessments.customTests")}</legend>
        {[0, 1, 2].map((i) => (
          <div key={i} className="grid grid-cols-[1fr_110px_130px] gap-2">
            <Input name="customLabel" maxLength={120} placeholder={t("assessments.customLabel")} aria-label={t("assessments.customLabel")} />
            <Select name="customUnit" aria-label={t("assessments.unit")} defaultValue="reps">
              {UNITS.map((u) => <option key={u} value={u}>{t(`assessments.units.${u}` as MessageKey)}</option>)}
            </Select>
            <Select name="customDir" aria-label={t("assessments.direction")} defaultValue="higher">
              <option value="higher">{t("assessments.higherBetter")}</option>
              <option value="lower">{t("assessments.lowerBetter")}</option>
            </Select>
          </div>
        ))}
      </fieldset>
      <Button type="submit" loading={pending}>{t("common.save")}</Button>
    </form>
  );
}
