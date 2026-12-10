"use client";

import { useActionState, useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { ACTION_TYPES, CONFIG_FIELD, TRIGGERS, type AutomationAction, type Trigger } from "@/lib/automations";
import { deleteAutomationAction, saveAutomationAction, saveQuietHoursAction, toggleAutomationAction } from "@/server/automation-actions";

export function AutomationToggle({ id, enabled, label }: { id: string; enabled: boolean; label: string }) {
  const { t } = useT();
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex items-center gap-2">
      <button type="button" role="switch" aria-checked={enabled} aria-label={label} disabled={busy}
        onClick={() => start(async () => { setError(null); const r = await toggleAutomationAction(id, !enabled); if (!r.ok) setError(t(r.error as MessageKey)); })}
        className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors ${enabled ? "border-gold bg-gold" : "border-line bg-bg-2"} disabled:opacity-60`}>
        <span className={`absolute top-0.5 size-[18px] rounded-full bg-fg transition-all ${enabled ? "left-[22px]" : "left-0.5"}`} />
      </button>
      {error && <span role="alert" className="text-xs text-danger">{error}</span>}
    </span>
  );
}

export interface AutomationValues { id?: string; name: string; trigger?: Trigger; enabled: boolean; config: Record<string, number>; actions: AutomationAction[]; isSystem?: boolean }

export function AutomationForm({ initial }: { initial: AutomationValues }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveAutomationAction, initialState);
  const [trigger, setTrigger] = useState<Trigger>(initial.trigger ?? "checkin_due");
  const cfg = CONFIG_FIELD[trigger];
  const find = (type: string) => initial.actions.find((a) => a.type === type);
  const [selected, setSelected] = useState<Set<string>>(new Set(initial.actions.map((a) => a.type)));
  const toggle = (type: string, on: boolean) => setSelected((s) => { const n = new Set(s); if (on) n.add(type); else n.delete(type); return n; });
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="id" value={initial.id ?? ""} />
      <FormError error={state.error} />
      {state.ok && state.message && <Alert tone="success">{t(state.message as MessageKey)}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("automations.name")}>{(p) => <Input {...p} name="name" required maxLength={120} defaultValue={initial.name} />}</Field>
        <Field label={t("automations.trigger")}>{(p) => (
          initial.id
            ? <Input {...p} readOnly value={t(`automations.triggers.${trigger}`)} />
            : <Select {...p} name="trigger" value={trigger} onChange={(e) => setTrigger(e.target.value as Trigger)}>
                {TRIGGERS.map((tr) => <option key={tr} value={tr}>{t(`automations.triggers.${tr}`)}</option>)}
              </Select>
        )}</Field>
      </div>
      {cfg && (
        <Field label={t(`automations.config.${trigger}` as MessageKey)}>{(p) => (
          <Input {...p} name="config" type="number" min={cfg.min} max={cfg.max} required defaultValue={initial.config[cfg.key] ?? cfg.default} className="w-32" key={trigger} />
        )}</Field>
      )}
      <Checkbox name="enabled" defaultChecked={initial.enabled} label={t("automations.enabled")} />
      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold">{t("automations.actions.title")}</legend>
        <p className="text-xs text-fg-3">{t("automations.actions.placeholders")}</p>
        {ACTION_TYPES.map((type) => (
          <div key={type} className="rounded-lg border border-line p-3">
            <Checkbox name={`act_${type}`} checked={selected.has(type)} onChange={(e) => toggle(type, e.target.checked)} label={t(`automations.actions.${type}`)} />
            {selected.has(type) && (type === "message_client" || type === "email_client") && (
              <Field label={t("automations.actions.template")}>{(p) => <Textarea {...p} name={`template_${type}`} rows={3} required maxLength={2000} defaultValue={find(type)?.template ?? ""} />}</Field>
            )}
            {selected.has(type) && type === "create_task" && (
              <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
                <Field label={t("automations.actions.taskTitle")}>{(p) => <Input {...p} name="task_title" required maxLength={200} defaultValue={find(type)?.title ?? ""} />}</Field>
                <Field label={t("automations.actions.dueDays")}>{(p) => <Input {...p} name="task_due" type="number" min={0} max={60} defaultValue={find(type)?.dueDays ?? 1} />}</Field>
              </div>
            )}
          </div>
        ))}
        {selected.size === 0 && <p className="text-xs text-warning">{t("automations.actions.noneSelected")}</p>}
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={pending} disabled={selected.size === 0}>{t("automations.save")}</Button>
        {initial.id && !initial.isSystem && (
          <ConfirmButton variant="danger" size="md" label={t("automations.delete")} question={t("automations.deleteQuestion")} onConfirm={() => deleteAutomationAction(initial.id!)} />
        )}
      </div>
    </form>
  );
}

export function QuietHoursForm({ initial }: { initial: { enabled: boolean; start: string; end: string } }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveQuietHoursAction, initialState);
  return (
    <form action={action} className="space-y-3">
      <FormError error={state.error} />
      {state.ok && state.message && <Alert tone="success">{t(state.message as MessageKey)}</Alert>}
      <Checkbox name="enabled" defaultChecked={initial.enabled} label={t("automations.quiet.enabled")} />
      <div className="flex flex-wrap items-end gap-3">
        <Field label={t("automations.quiet.start")}>{(p) => <Input {...p} name="start" type="time" required defaultValue={initial.start} className="w-32" />}</Field>
        <Field label={t("automations.quiet.end")}>{(p) => <Input {...p} name="end" type="time" required defaultValue={initial.end} className="w-32" />}</Field>
        <Button type="submit" variant="secondary" loading={pending}>{t("common.save")}</Button>
      </div>
    </form>
  );
}
