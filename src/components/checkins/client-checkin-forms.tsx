"use client";

import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState, useEffect, useState } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { requestCheckinAction, saveScheduleAction } from "@/app/app/check-ins/actions";

type Tpl = { id: string; name: string };

export function ScheduleForm(props: { clientId: string; templates: Tpl[]; defaultDate: string }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  if (!open) return <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>{t("checkins.schedule.add")}</Button>;
  return <ScheduleFormInner {...props} onClose={() => setOpen(false)} />;
}

function ScheduleFormInner({ clientId, templates, defaultDate, onClose }: { clientId: string; templates: Tpl[]; defaultDate: string; onClose: () => void }) {
  const { t } = useT();
  const [interval, setIntervalValue] = useState("7");
  const [state, action, pending] = useActionState(saveScheduleAction, initialState);
  const keep = useKeepForm(action, state);
  useEffect(() => { if (state.ok) onClose(); }, [state, onClose]);
  return (
    <form {...keep} className="w-full space-y-3 rounded-lg border border-line p-3">
      <input type="hidden" name="clientId" value={clientId} />
      <FormError error={state.error} />
      <Field label={t("checkins.schedule.template")}>{(p) => (
        <Select {...p} name="templateId" required>{templates.map((tpl) => <option key={tpl.id} value={tpl.id}>{tpl.name}</option>)}</Select>
      )}</Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("checkins.schedule.interval")}>{(p) => (
          <Select {...p} name="interval" value={interval} onChange={(e) => setIntervalValue(e.target.value)}>
            <option value="7">{t("checkins.schedule.weekly")}</option>
            <option value="14">{t("checkins.schedule.biweekly")}</option>
            <option value="28">{t("checkins.schedule.every4weeks")}</option>
            <option value="custom">{t("checkins.schedule.custom")}</option>
          </Select>
        )}</Field>
        {interval === "custom" && (
          <Field label={t("checkins.schedule.custom")}>{(p) => <Input {...p} name="customDays" type="number" min={1} max={120} required />}</Field>
        )}
        <Field label={t("checkins.schedule.startDate")} hint={t("checkins.schedule.startHint")}>{(p) => <Input {...p} type="date" name="start_date" defaultValue={defaultDate} required />}</Field>
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onClose}>{t("common.cancel")}</Button>
        <Button type="submit" size="sm" loading={pending}>{t("common.save")}</Button>
      </div>
    </form>
  );
}

export function RequestCheckinForm({ clientId, templates }: { clientId: string; templates: Tpl[] }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(requestCheckinAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="clientId" value={clientId} />
      <label htmlFor={`rq-${clientId}`} className="sr-only">{t("checkins.schedule.template")}</label>
      <Select id={`rq-${clientId}`} name="templateId" className="h-9 w-48">{templates.map((tpl) => <option key={tpl.id} value={tpl.id}>{tpl.name}</option>)}</Select>
      <Button type="submit" variant="secondary" size="sm" loading={pending}>{t("checkins.schedule.requestNow")}</Button>
      <FormError error={state.error} />
      {state.ok && state.message && <p role="status" className="text-sm text-success">{t(state.message as MessageKey)}</p>}
    </form>
  );
}
