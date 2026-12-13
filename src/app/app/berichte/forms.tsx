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
import { createReportAction, saveReportCommentAction, saveReportTemplateAction } from "./actions";

const SECTIONS = ["training", "nutrition", "checkins", "activities", "progress", "tasks", "habits"] as const;

export function ReportTemplateForm({ template }: {
  template?: { id: string; name: string; intro: string | null; sections: string[]; period_days: number; auto_generate: boolean; weekday: number };
}) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveReportTemplateAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="space-y-3">
      <input type="hidden" name="id" value={template?.id ?? ""} />
      <FormError error={state.error} />
      {state.ok && state.message && <Alert tone="success">{t(state.message as MessageKey)}</Alert>}
      <Field label={t("weeklyReports.templateName")}>{(p) => <Input {...p} name="name" required maxLength={120} defaultValue={template?.name ?? t("weeklyReports.defaultName")} />}</Field>
      <Field label={t("weeklyReports.intro")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="intro" maxLength={2000} defaultValue={template?.intro ?? ""} />}</Field>
      <fieldset>
        <legend className="mb-1 text-sm font-medium">{t("weeklyReports.sections")}</legend>
        <div className="grid grid-cols-2 gap-x-4">
          {SECTIONS.map((s) => <Checkbox key={s} name="sections" value={s} label={t(`weeklyReports.section.${s}`)} defaultChecked={template ? template.sections.includes(s) : s !== "habits"} />)}
        </div>
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("weeklyReports.period")}>{(p) => (
          <Select {...p} name="period_days" defaultValue={String(template?.period_days ?? 7)}>
            {[7, 14, 28, 30].map((d) => <option key={d} value={d}>{t("weeklyReports.days", { count: d })}</option>)}
          </Select>
        )}</Field>
        <Field label={t("weeklyReports.weekday")}>{(p) => (
          <Select {...p} name="weekday" defaultValue={String(template?.weekday ?? 0)}>
            {[0, 1, 2, 3, 4, 5, 6].map((d) => <option key={d} value={d}>{t(`training.weekdays.${d}` as MessageKey)}</option>)}
          </Select>
        )}</Field>
      </div>
      <Checkbox name="auto_generate" label={t("weeklyReports.autoGenerate")} defaultChecked={template?.auto_generate ?? false} />
      <p className="text-xs text-fg-3">{t("weeklyReports.autoHint")}</p>
      <Button type="submit" size="sm" loading={pending}>{t("common.save")}</Button>
    </form>
  );
}

export function CreateReportForm({ clients, templates, defaults }: {
  clients: { id: string; name: string }[]; templates: { id: string; name: string }[];
  defaults: { clientId?: string; from: string; to: string; title: string };
}) {
  const { t } = useT();
  const [state, action, pending] = useActionState(createReportAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="space-y-3">
      <FormError error={state.error} />
      <Field label={t("weeklyReports.client")}>{(p) => (
        <Select {...p} name="clientId" required defaultValue={defaults.clientId ?? ""}>
          <option value="" disabled>{t("weeklyReports.chooseClient")}</option>
          {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      )}</Field>
      <Field label={t("weeklyReports.template")}>{(p) => (
        <Select {...p} name="templateId" defaultValue="">
          <option value="">{t("weeklyReports.noTemplate")}</option>
          {templates.map((tpl) => <option key={tpl.id} value={tpl.id}>{tpl.name}</option>)}
        </Select>
      )}</Field>
      <Field label={t("weeklyReports.reportTitle")}>{(p) => <Input {...p} name="title" required maxLength={160} defaultValue={defaults.title} />}</Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("reports.from")}>{(p) => <Input {...p} type="date" name="from" required defaultValue={defaults.from} />}</Field>
        <Field label={t("reports.to")}>{(p) => <Input {...p} type="date" name="to" required defaultValue={defaults.to} />}</Field>
      </div>
      <Button type="submit" loading={pending}>{t("weeklyReports.create")}</Button>
    </form>
  );
}

export function ReportCommentForm({ id, title, comment, locked }: { id: string; title: string; comment: string; locked: boolean }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveReportCommentAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="space-y-3 print:hidden">
      <input type="hidden" name="id" value={id} />
      <FormError error={state.error} />
      {state.ok && <Alert tone="success">{t("common.savedSuccess")}</Alert>}
      <Field label={t("weeklyReports.reportTitle")}>{(p) => <Input {...p} name="title" required maxLength={160} defaultValue={title} disabled={locked} />}</Field>
      <Field label={t("weeklyReports.comment")} hint={t("weeklyReports.commentHint")}>{(p) => <Textarea {...p} name="coach_comment" rows={6} maxLength={8000} defaultValue={comment} disabled={locked} />}</Field>
      {!locked && <Button type="submit" size="sm" variant="secondary" loading={pending}>{t("common.save")}</Button>}
    </form>
  );
}
