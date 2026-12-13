"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { ACTIVITY_TYPES } from "@/lib/habits";
import { addHabitCommentAction, logActivityAction, planActivityAction, saveHabitAction } from "@/server/daily-actions";

/**
 * Auf-/zuklappbares Formular: Eingaben bleiben bei Fehlern erhalten (useKeepForm); nach Erfolg wird das
 * Formular per neuem key komplett neu aufgebaut – auch kontrollierte Felder wie die Aktivitätsart.
 */
function useToggleForm<S extends { ok?: boolean }>(action: (form: FormData) => void, state: S) {
  const [open, setOpen] = useState(false);
  const form = useKeepForm(action, state, { resetOnSuccess: false });
  const [prev, setPrev] = useState(state);
  const [gen, setGen] = useState(0);
  if (prev !== state) { setPrev(state); if (state.ok) setGen((g) => g + 1); }
  return { open, setOpen, form, gen };
}

export function HabitForm({ clientId, today }: { clientId: string; today: string }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveHabitAction, initialState);
  const { open, setOpen, form, gen } = useToggleForm(action, state);
  const [kind, setKind] = useState("check");
  const [frequency, setFrequency] = useState("daily");
  // Nach Erfolg auch die Auswahl zurücksetzen (sonst passt die Anzeige nicht zu den neu aufgebauten Feldern)
  const [seenGen, setSeenGen] = useState(gen);
  if (seenGen !== gen) { setSeenGen(gen); setKind("check"); setFrequency("daily"); }
  if (!open) return <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>{t("habits.add")}</Button>;
  return (
    <form key={gen} {...form} className="space-y-3 rounded-lg border border-line p-3">
      <input type="hidden" name="clientId" value={clientId} />
      <FormError error={state.error} />
      {state.ok && <p role="status" className="text-sm text-success">{t("habits.saved")}</p>}
      <Field label={t("habits.titleLabel")}>{(p) => <Input {...p} name="title" maxLength={120} required />}</Field>
      <Field label={t("habits.description")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="description" maxLength={1000} />}</Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={t("habits.kind")}>{(p) => (
          <Select {...p} name="kind" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="check">{t("habits.kinds.check")}</option><option value="count">{t("habits.kinds.count")}</option>
          </Select>
        )}</Field>
        {kind === "count" && (
          <>
            <Field label={t("habits.target")}>{(p) => <Input {...p} name="target" type="number" min={0} step="any" required />}</Field>
            <Field label={t("habits.unit")}>{(p) => <Input {...p} name="unit" maxLength={20} />}</Field>
          </>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={t("habits.frequency")}>{(p) => (
          <Select {...p} name="frequency" value={frequency} onChange={(e) => setFrequency(e.target.value)}>
            <option value="daily">{t("habits.frequencies.daily")}</option><option value="weekly">{t("habits.frequencies.weekly")}</option>
          </Select>
        )}</Field>
        {frequency === "weekly" && <Field label={t("habits.timesPerWeek")}>{(p) => <Input {...p} name="timesPerWeek" type="number" min={1} max={7} defaultValue={3} required />}</Field>}
      </div>
      {frequency === "daily" && (
        <fieldset>
          <legend className="text-sm font-medium">{t("habits.weekdays")}</legend>
          <div className="mt-1 flex flex-wrap gap-1">
            {[0, 1, 2, 3, 4, 5, 6].map((d) => (
              <label key={d} className="flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-line px-2 text-sm has-[:checked]:border-gold has-[:checked]:text-gold">
                <input type="checkbox" name="weekdays" value={d} className="accent-[var(--cw-accent)]" />{t(`habits.weekdayShort.${d}` as MessageKey)}
              </label>
            ))}
          </div>
          <p className="mt-1 text-xs text-fg-3">{t("habits.weekdaysHint")}</p>
        </fieldset>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("habits.startDate")}>{(p) => <Input {...p} name="start_date" type="date" defaultValue={today} required />}</Field>
        <Field label={t("habits.endDate")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="end_date" type="date" />}</Field>
      </div>
      <Checkbox name="streaks" label={<>{t("habits.streaks")}<span className="block text-xs text-fg-3">{t("habits.streaksHint")}</span></>} />
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
        <Button type="submit" size="sm" loading={pending}>{t("common.save")}</Button>
      </div>
    </form>
  );
}

export function HabitCommentForm({ habitId }: { habitId: string }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(addHabitCommentAction, initialState);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok) ref.current?.reset(); }, [state]);
  return (
    <form ref={ref} action={action} className="flex gap-2">
      <input type="hidden" name="habitId" value={habitId} />
      <label htmlFor={`hc-${habitId}`} className="sr-only">{t("habits.comment")}</label>
      <Input id={`hc-${habitId}`} name="body" maxLength={2000} required placeholder={t("habits.comment")} className="h-9" />
      <Button type="submit" size="sm" variant="secondary" loading={pending}>{t("habits.addComment")}</Button>
      <FormError error={state.error} />
    </form>
  );
}

function TypeFields({ defaultType = "running" }: { defaultType?: string }) {
  const { t } = useT();
  const [type, setType] = useState(defaultType);
  return (
    <>
      <Field label={t("activities.type")}>{(p) => (
        <Select {...p} name="type" value={type} onChange={(e) => setType(e.target.value)}>
          {ACTIVITY_TYPES.map((a) => <option key={a} value={a}>{t(`activities.types.${a}`)}</option>)}
        </Select>
      )}</Field>
      {type === "other" && <Field label={t("activities.customType")}>{(p) => <Input {...p} name="customType" maxLength={60} />}</Field>}
    </>
  );
}

export function PlanActivityForm({ clientId, today }: { clientId: string; today: string }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(planActivityAction, initialState);
  const { open, setOpen, form, gen } = useToggleForm(action, state);
  if (!open) return <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>{t("activities.plan")}</Button>;
  return (
    <form key={gen} {...form} className="space-y-3 rounded-lg border border-line p-3">
      <input type="hidden" name="clientId" value={clientId} />
      <FormError error={state.error} />
      {state.ok && <p role="status" className="text-sm text-success">{t("activities.saved")}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <TypeFields />
        <Field label={t("activities.date")}>{(p) => <Input {...p} name="planned_date" type="date" defaultValue={today} required />}</Field>
        <Field label={t("activities.targetDuration")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="targetDuration" type="number" min={1} step="any" />}</Field>
        <Field label={t("activities.targetDistance")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="targetDistance" type="number" min={0} step="any" />}</Field>
      </div>
      <Field label={t("activities.coachNote")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="coachNote" rows={2} maxLength={1000} />}</Field>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
        <Button type="submit" size="sm" loading={pending}>{t("activities.plan")}</Button>
      </div>
    </form>
  );
}

/** Kunde: neue Aktivität erfassen oder geplante als erledigt eintragen. */
export function LogActivityForm({ today, planned }: { today: string; planned?: { id: string; type: string; duration?: number | null; distance?: number | null } }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(logActivityAction, initialState);
  const { open, setOpen, form, gen } = useToggleForm(action, state);
  if (!open || (planned && state.ok)) {
    return <Button variant={planned ? "primary" : "secondary"} size="sm" onClick={() => setOpen(true)}>{planned ? t("activities.complete") : t("activities.log")}</Button>;
  }
  return (
    <form key={gen} {...form} className="w-full space-y-3 rounded-lg border border-line p-3">
      <input type="hidden" name="plannedId" value={planned?.id ?? ""} />
      <FormError error={state.error} />
      {state.ok && <p role="status" className="text-sm text-success">{t("activities.saved")}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {planned ? <input type="hidden" name="type" value={planned.type} /> : <TypeFields />}
        <Field label={t("activities.date")}>{(p) => <Input {...p} name="performed_on" type="date" defaultValue={today} max={today} required />}</Field>
        <Field label={t("activities.duration")}>{(p) => <Input {...p} name="duration" type="number" min={1} step="any" inputMode="decimal" defaultValue={planned?.duration ?? undefined} required />}</Field>
        <Field label={t("activities.distance")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="distance" type="number" min={0} step="any" inputMode="decimal" defaultValue={planned?.distance ?? undefined} />}</Field>
        <Field label={t("activities.heartRate")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="hr" type="number" min={30} max={250} inputMode="numeric" />}</Field>
        <Field label={t("activities.rpe")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="rpe" type="number" min={1} max={10} inputMode="numeric" />}</Field>
        <Field label={t("activities.steps")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="steps" type="number" min={0} inputMode="numeric" />}</Field>
      </div>
      <Field label={t("activities.notes")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="notes" rows={2} maxLength={2000} />}</Field>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
        <Button type="submit" size="sm" loading={pending}>{t("common.save")}</Button>
      </div>
    </form>
  );
}

