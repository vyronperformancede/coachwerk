"use client";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { Alert } from "@/components/ui/feedback";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { initialState } from "@/lib/action-state";
import type { AssessmentTest } from "@/lib/assessments";
import { createAssessmentAction, deleteAssessmentAction, saveAssessmentMetaAction, saveAssessmentResultsAction } from "./actions";

export function CreateAssessmentForm({ clientId, templates, today }: { clientId: string; templates: { id: string; name: string }[]; today: string }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(createAssessmentAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="space-y-3">
      <input type="hidden" name="clientId" value={clientId} />
      <FormError error={state.error} />
      <Field label={t("assessments.template")}>{(p) => (
        <Select {...p} name="templateId" required defaultValue={templates[0]?.id ?? ""}>
          {templates.map((tpl) => <option key={tpl.id} value={tpl.id}>{tpl.name}</option>)}
        </Select>
      )}</Field>
      <Field label={t("assessments.assessmentTitle")}>{(p) => <Input {...p} name="title" required maxLength={160} defaultValue={t("assessments.defaultTitle")} />}</Field>
      <Field label={t("assessments.date")}>{(p) => <Input {...p} type="date" name="performed_on" required defaultValue={today} />}</Field>
      <Button type="submit" loading={pending}>{t("assessments.start")}</Button>
    </form>
  );
}

export function ResultsForm({ id, clientId, tests, results }: {
  id: string; clientId: string; tests: AssessmentTest[]; results: Record<string, { value: number | null; note: string | null }>;
}) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveAssessmentResultsAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="clientId" value={clientId} />
      <FormError error={state.error} />
      {state.ok && state.message && <Alert tone="success">{t(state.message as MessageKey)}</Alert>}
      <div className="divide-y divide-line">
        {tests.map((test) => (
          <div key={test.key} className="grid gap-2 py-3 sm:grid-cols-[1fr_140px_1fr] sm:items-start">
            <div>
              <label htmlFor={`v_${test.key}`} className="text-sm font-medium">{test.label}</label>
              <p className="text-xs text-fg-3">{t(`assessments.units.${test.unit}` as MessageKey)} · {test.higher_is_better ? t("assessments.higherBetter") : t("assessments.lowerBetter")}</p>
              {test.instructions && <p className="mt-1 text-xs text-fg-3">{test.instructions}</p>}
            </div>
            <Input id={`v_${test.key}`} name={`v_${test.key}`} inputMode="decimal" defaultValue={results[test.key]?.value ?? ""}
              aria-invalid={state.fieldErrors?.[test.key] ? true : undefined} />
            <Input name={`n_${test.key}`} maxLength={1000} placeholder={t("assessments.note")} aria-label={`${t("assessments.note")}: ${test.label}`} defaultValue={results[test.key]?.note ?? ""} />
          </div>
        ))}
      </div>
      <Button type="submit" loading={pending}>{t("assessments.saveResults")}</Button>
    </form>
  );
}

export function AssessmentMetaForm({ a, clientId }: {
  a: { id: string; title: string; performed_on: string; coach_comment: string | null; visible_to_client: boolean }; clientId: string;
}) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveAssessmentMetaAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <div className="space-y-3">
      <form {...keep} className="space-y-3">
        <input type="hidden" name="id" value={a.id} />
        <input type="hidden" name="clientId" value={clientId} />
        <FormError error={state.error} />
        {state.ok && state.message && <Alert tone="success">{t(state.message as MessageKey)}</Alert>}
        <Field label={t("assessments.assessmentTitle")}>{(p) => <Input {...p} name="title" required maxLength={160} defaultValue={a.title} />}</Field>
        <Field label={t("assessments.date")}>{(p) => <Input {...p} type="date" name="performed_on" required defaultValue={a.performed_on} />}</Field>
        <Field label={t("assessments.comment")} optionalLabel={t("common.optional")} hint={t("assessments.commentHint")}>
          {(p) => <Textarea {...p} name="coach_comment" maxLength={8000} defaultValue={a.coach_comment ?? ""} />}
        </Field>
        <Checkbox name="visible_to_client" label={t("assessments.visible")} defaultChecked={a.visible_to_client} />
        <Button type="submit" size="sm" loading={pending}>{t("common.save")}</Button>
      </form>
      <ConfirmButton label={t("common.delete")} question={t("assessments.deleteQuestion")} onConfirm={async () => {
        const f = new FormData(); f.set("id", a.id); f.set("clientId", clientId); await deleteAssessmentAction(f);
      }} />
    </div>
  );
}
