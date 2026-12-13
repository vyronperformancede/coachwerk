"use client";

import { useKeepForm } from "@/components/ui/use-keep-form";
import { Fragment, useActionState, useState, useTransition } from "react";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import {
  CLIENT_STATUSES, CONDITION_KINDS, CONFIG_FIELD, MAX_CONDITIONS, MAX_STEPS, STEP_TYPES, TRIGGERS, splitWait,
  type Condition, type ConditionKind, type FlowStep, type StepType, type Trigger,
} from "@/lib/automations";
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

export interface AutomationValues {
  id?: string; name: string; trigger?: Trigger; enabled: boolean; config: Record<string, number>;
  actions: FlowStep[]; conditions?: Condition[]; isSystem?: boolean;
}

type Group = { id: string; name: string };
type Editable<T> = T & { key: string };
let keySeq = 0;
const withKey = <T,>(x: T): Editable<T> => ({ ...x, key: `k${++keySeq}` });

function ConditionFields({ value, onChange, groups }: { value: Condition; onChange: (c: Condition) => void; groups: Group[] }) {
  const { t } = useT();
  const defaults: Record<ConditionKind, string> = { has_account: "true", active_contract: "true", client_status: "active", client_tag: "", client_group: groups[0]?.id ?? "" };
  return (
    <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <Field label={t("automationFlow.conditionKind")}>{(p) => (
        <Select {...p} value={value.kind} onChange={(e) => { const kind = e.target.value as ConditionKind; onChange({ kind, value: defaults[kind], negate: value.negate }); }}>
          {CONDITION_KINDS.filter((k) => k !== "client_group" || groups.length > 0).map((k) => <option key={k} value={k}>{t(`automationFlow.kinds.${k}` as MessageKey)}</option>)}
        </Select>
      )}</Field>
      <Field label={t("automationFlow.conditionValue")}>{(p) => (
        value.kind === "client_tag"
          ? <Input {...p} value={value.value} maxLength={60} required onChange={(e) => onChange({ ...value, value: e.target.value })} />
          : <Select {...p} value={value.value} onChange={(e) => onChange({ ...value, value: e.target.value })}>
              {value.kind === "client_status" && CLIENT_STATUSES.map((st) => <option key={st} value={st}>{t(`automationFlow.statuses.${st}` as MessageKey)}</option>)}
              {value.kind === "client_group" && groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              {(value.kind === "has_account" || value.kind === "active_contract") && <><option value="true">{t("automationFlow.yes")}</option><option value="false">{t("automationFlow.no")}</option></>}
            </Select>
      )}</Field>
      <Checkbox checked={!!value.negate} onChange={(e) => onChange({ ...value, negate: e.target.checked || undefined })} label={t("automationFlow.negate")} />
    </div>
  );
}

export function AutomationForm({ initial, groups = [] }: { initial: AutomationValues; groups?: Group[] }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveAutomationAction, initialState);
  const keep = useKeepForm(action, state);
  const [trigger, setTrigger] = useState<Trigger>(initial.trigger ?? "checkin_due");
  const cfg = CONFIG_FIELD[trigger];
  const [conditions, setConditions] = useState<Editable<Condition>[]>(() => (initial.conditions ?? []).map(withKey));
  const [steps, setSteps] = useState<Editable<FlowStep>[]>(() => initial.actions.map(withKey));
  const [addType, setAddType] = useState<StepType>("notify_coach");
  const strip = <T extends { key: string }>(x: T) => { const { key: _k, ...rest } = x; void _k; return rest; };
  const update = (i: number, patch: Partial<FlowStep>) => setSteps((s) => s.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i: number, d: -1 | 1) => setSteps((s) => { const n = [...s]; const [x] = n.splice(i, 1); n.splice(i + d, 0, x); return n; });
  const newStep = (type: StepType): FlowStep =>
    type === "wait" ? { type, hours: 24 } : type === "create_task" ? { type, title: "", dueDays: 1 } : type === "message_client" || type === "email_client" ? { type, template: "" } : { type };
  const realSteps = steps.filter((s) => s.type !== "wait").length;
  return (
    <form {...keep} className="space-y-5">
      <input type="hidden" name="id" value={initial.id ?? ""} />
      <input type="hidden" name="steps_json" value={JSON.stringify(steps.map(strip))} />
      <input type="hidden" name="conditions_json" value={JSON.stringify(conditions.map(strip))} />
      <FormError error={state.error} />
      {state.ok && state.message && <Alert tone="success">{t(state.message as MessageKey)}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("automations.name")}>{(p) => <Input {...p} name="name" required maxLength={120} defaultValue={initial.name} />}</Field>
        <Checkbox name="enabled" defaultChecked={initial.enabled} label={t("automations.enabled")} />
      </div>

      <ol className="space-y-0" aria-label={t("automationFlow.flow")}>
        <li className="rounded-xl border border-gold/60 bg-bg-2 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-gold">{t("automationFlow.when")}</p>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            <Field label={t("automations.trigger")}>{(p) => (
              initial.id
                ? <Input {...p} readOnly value={t(`automations.triggers.${trigger}`)} />
                : <Select {...p} name="trigger" value={trigger} onChange={(e) => setTrigger(e.target.value as Trigger)}>
                    {TRIGGERS.map((tr) => <option key={tr} value={tr}>{t(`automations.triggers.${tr}`)}</option>)}
                  </Select>
            )}</Field>
            {cfg && (
              <Field label={t(`automations.config.${trigger}` as MessageKey)}>{(p) => (
                <Input {...p} name="config" type="number" min={cfg.min} max={cfg.max} required defaultValue={initial.config[cfg.key] ?? cfg.default} className="w-32" key={trigger} />
              )}</Field>
            )}
          </div>
        </li>
        <li aria-hidden className="ml-6 h-5 border-l-2 border-line" />
        <li className="rounded-xl border border-line p-4" data-testid="flow-conditions">
          <p className="text-xs font-semibold uppercase tracking-wide text-fg-2">{t("automationFlow.onlyIf")}</p>
          {conditions.length === 0 && <p className="mt-1 text-sm text-fg-3">{t("automationFlow.noConditions")}</p>}
          <div className="mt-2 space-y-3">
            {conditions.map((c, i) => (
              <div key={c.key} className="rounded-lg bg-bg-2 p-3">
                <ConditionFields value={c} groups={groups} onChange={(v) => setConditions((cs) => cs.map((x, j) => (j === i ? { ...v, key: x.key } : x)))} />
                <Button type="button" variant="ghost" size="sm" onClick={() => setConditions((cs) => cs.filter((_, j) => j !== i))}>{t("automationFlow.removeCondition")}</Button>
              </div>
            ))}
          </div>
          {conditions.length < MAX_CONDITIONS && (
            <Button type="button" variant="secondary" size="sm" className="mt-2" onClick={() => setConditions((cs) => [...cs, withKey<Condition>({ kind: "has_account", value: "true" })])}>{t("automationFlow.addCondition")}</Button>
          )}
        </li>
        {steps.map((s, i) => (
          <Fragment key={s.key}>
            <li aria-hidden className="ml-6 h-5 border-l-2 border-line" />
            <li className={`rounded-xl border p-4 ${s.type === "wait" ? "border-dashed border-line bg-bg" : "border-line bg-bg-2"}`} data-testid="flow-step">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold">{t("automationFlow.step", { n: i + 1 })} · {t(`automations.actions.${s.type}` as MessageKey)}</p>
                <div className="flex gap-1">
                  <Button type="button" variant="ghost" size="sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label={t("automationFlow.moveUp", { n: i + 1 })}><ArrowUp className="size-4" aria-hidden /></Button>
                  <Button type="button" variant="ghost" size="sm" disabled={i === steps.length - 1} onClick={() => move(i, 1)} aria-label={t("automationFlow.moveDown", { n: i + 1 })}><ArrowDown className="size-4" aria-hidden /></Button>
                  <Button type="button" variant="ghost" size="sm" disabled={steps.length === 1} onClick={() => setSteps((x) => x.filter((_, j) => j !== i))} aria-label={t("automationFlow.removeStep", { n: i + 1 })}><Trash2 className="size-4" aria-hidden /></Button>
                </div>
              </div>
              <div className="mt-2 space-y-3">
                {(s.type === "message_client" || s.type === "email_client") && (
                  <Field label={t("automations.actions.template")} hint={<>{t("automations.actions.placeholders")}<br />{t("automations.actions.languageHint")}</>}>{(p) => (
                    <Textarea {...p} rows={3} required maxLength={2000} value={s.template ?? ""} onChange={(e) => update(i, { template: e.target.value })} />
                  )}</Field>
                )}
                {s.type === "create_task" && (
                  <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
                    <Field label={t("automations.actions.taskTitle")}>{(p) => <Input {...p} required maxLength={200} value={s.title ?? ""} onChange={(e) => update(i, { title: e.target.value })} />}</Field>
                    <Field label={t("automations.actions.dueDays")}>{(p) => <Input {...p} type="number" min={0} max={60} value={s.dueDays ?? 0} onChange={(e) => update(i, { dueDays: Number(e.target.value) })} />}</Field>
                  </div>
                )}
                {s.type === "wait" && (() => {
                  const w = splitWait(s.hours ?? 24);
                  return (
                    <div className="flex flex-wrap items-end gap-3">
                      <Field label={t("automationFlow.waitFor")}>{(p) => (
                        <Input {...p} type="number" min={1} max={w.unit === "days" ? 60 : 1440} required className="w-28" value={w.amount}
                          onChange={(e) => update(i, { hours: Number(e.target.value) * (w.unit === "days" ? 24 : 1) })} />
                      )}</Field>
                      <Field label={t("automationFlow.unit")}>{(p) => (
                        <Select {...p} value={w.unit} onChange={(e) => update(i, { hours: e.target.value === "days" ? w.amount * 24 : w.amount })}>
                          <option value="hours">{t("automationFlow.hours")}</option><option value="days">{t("automationFlow.days")}</option>
                        </Select>
                      )}</Field>
                    </div>
                  );
                })()}
                {s.type !== "wait" && (
                  <div className="rounded-lg border border-line p-3">
                    <Checkbox checked={!!s.when} onChange={(e) => update(i, { when: e.target.checked ? { kind: "has_account", value: "true" } : undefined })} label={t("automationFlow.stepCondition")} />
                    {s.when && <ConditionFields value={s.when} groups={groups} onChange={(v) => update(i, { when: v })} />}
                  </div>
                )}
              </div>
            </li>
          </Fragment>
        ))}
      </ol>
      {steps.length < MAX_STEPS && (
        <div className="flex flex-wrap items-end gap-2">
          <Field label={t("automationFlow.addStepType")}>{(p) => (
            <Select {...p} value={addType} onChange={(e) => setAddType(e.target.value as StepType)}>
              {STEP_TYPES.map((x) => <option key={x} value={x}>{t(`automations.actions.${x}` as MessageKey)}</option>)}
            </Select>
          )}</Field>
          <Button type="button" variant="secondary" onClick={() => setSteps((x) => [...x, withKey(newStep(addType))])}>{t("automationFlow.addStep")}</Button>
        </div>
      )}
      {realSteps === 0 && <p className="text-xs text-warning">{t("automations.actions.noneSelected")}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={pending} disabled={realSteps === 0}>{t("automations.save")}</Button>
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
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="space-y-3">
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
