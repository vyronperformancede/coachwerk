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
import { SURVEY_KINDS } from "@/lib/surveys";
import { createSurveyAction, sendSurveyAction } from "./actions";

export function CreateSurveyForm() {
  const { t } = useT();
  const [state, action, pending] = useActionState(createSurveyAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="space-y-3">
      <FormError error={state.error} />
      {state.ok && state.message && <Alert tone="success">{t(state.message as MessageKey)}</Alert>}
      <Field label={t("retention.surveyKind")}>{(p) => (
        <Select {...p} name="kind" defaultValue="satisfaction">
          {SURVEY_KINDS.map((k) => <option key={k} value={k}>{t(`retention.kinds.${k}` as MessageKey)}</option>)}
        </Select>
      )}</Field>
      <Field label={t("retention.surveyTitle")}>{(p) => <Input {...p} name="title" required maxLength={160} defaultValue={t("retention.defaultTitle")} />}</Field>
      <Field label={t("retention.intro")} optionalLabel={t("common.optional")} hint={t("retention.introHint")}>{(p) => <Textarea {...p} name="intro" maxLength={2000} />}</Field>
      <Button type="submit" loading={pending}>{t("retention.createSurvey")}</Button>
    </form>
  );
}

export function SendSurveyForm({ surveyId, clients }: { surveyId: string; clients: { id: string; name: string; open: boolean }[] }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(sendSurveyAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="space-y-3">
      <input type="hidden" name="surveyId" value={surveyId} />
      <FormError error={state.error} />
      {state.ok && state.message && <Alert tone="success">{t(state.message as MessageKey, state.data)}</Alert>}
      <p className="text-xs text-fg-3">{t("retention.sendHint")}</p>
      <div className="max-h-72 overflow-y-auto rounded-lg border border-line px-3">
        {clients.map((c) => (
          <Checkbox key={c.id} name="clientIds" value={c.id} disabled={c.open}
            label={c.open ? `${c.name} · ${t("retention.alreadyOpen")}` : c.name} />
        ))}
      </div>
      <Button type="submit" loading={pending} disabled={!clients.some((c) => !c.open)}>{t("retention.send")}</Button>
    </form>
  );
}
