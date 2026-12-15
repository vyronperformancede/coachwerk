"use client";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { Alert } from "@/components/ui/feedback";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { initialState } from "@/lib/action-state";
import { deleteAnalysisAction, saveAnalysisAction } from "@/app/app/videos/actions";

export function AnalysisMetaForm({ id, title, summary }: { id: string; title: string; summary: string | null }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveAnalysisAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <FormError error={state.error} />
      {state.ok && state.message && <Alert tone="success">{t(state.message as MessageKey)}</Alert>}
      <Field label={t("videoAnalysis.title")}>{(p) => <Input {...p} name="title" required maxLength={160} defaultValue={title} />}</Field>
      <Field label={t("videoAnalysis.summaryLabel")} hint={t("videoAnalysis.summaryHint")}>{(p) => <Textarea {...p} name="summary" maxLength={8000} rows={5} defaultValue={summary ?? ""} />}</Field>
      <Button type="submit" size="sm" loading={pending}>{t("common.save")}</Button>
    </form>
  );
}

export function DeleteAnalysisButton({ id }: { id: string }) {
  const { t } = useT();
  return <ConfirmButton label={t("videoAnalysis.delete")} question={t("videoAnalysis.deleteQuestion")} onConfirm={async () => { const f = new FormData(); f.set("id", id); await deleteAnalysisAction(f); }} />;
}
