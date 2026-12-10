"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { addNutritionFeedbackAction, assignNutritionPlanAction } from "@/app/app/ernaehrung/actions";

export function AssignNutritionForm({ clientId, plans, defaultDate }: { clientId: string; plans: { id: string; name: string; is_template: boolean }[]; defaultDate: string }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(assignNutritionPlanAction, initialState);
  if (!open) return <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>{t("nutrition.assign.assign")}</Button>;
  return (
    <form action={action} className="space-y-3 rounded-lg border border-line p-3">
      <input type="hidden" name="clientId" value={clientId} />
      <FormError error={state.error} />
      {state.ok && state.message && <p role="status" className="text-sm text-success">{t(state.message as MessageKey)}</p>}
      <Field label={t("nutrition.assign.title")}>{(p) => (
        <Select {...p} name="planId" required>{plans.map((pl) => <option key={pl.id} value={pl.id}>{pl.name}{pl.is_template ? ` (${t("nutrition.templates")})` : ""}</option>)}</Select>
      )}</Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("training.assign.startDate")}>{(p) => <Input {...p} type="date" name="start_date" defaultValue={defaultDate} required />}</Field>
        <Field label={t("training.assign.endDate")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} type="date" name="end_date" />}</Field>
      </div>
      <Checkbox name="individual" label={<>{t("training.assign.individual")}<span className="block text-xs text-fg-3">{t("training.assign.individualHint")}</span></>} />
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
        <Button type="submit" size="sm" loading={pending}>{t("nutrition.assign.assign")}</Button>
      </div>
    </form>
  );
}

export function NutritionFeedbackForm({ clientId, defaultDate }: { clientId: string; defaultDate: string }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(addNutritionFeedbackAction, initialState);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok) ref.current?.reset(); }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-2">
      <input type="hidden" name="clientId" value={clientId} />
      <FormError error={state.error} />
      <div className="grid gap-2 sm:grid-cols-[160px_1fr]">
        <label className="sr-only" htmlFor="nf-date">{t("nutrition.assign.feedback")}</label>
        <Input id="nf-date" type="date" name="log_date" defaultValue={defaultDate} required />
        <label className="sr-only" htmlFor="nf-body">{t("nutrition.assign.feedback")}</label>
        <Textarea id="nf-body" name="body" rows={2} maxLength={4000} required placeholder={t("nutrition.assign.feedbackPlaceholder")} />
      </div>
      <Button type="submit" size="sm" variant="secondary" loading={pending}>{t("nutrition.assign.sendFeedback")}</Button>
    </form>
  );
}
