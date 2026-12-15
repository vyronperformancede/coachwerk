"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { formatDate } from "@/i18n/format";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { cn } from "@/components/ui/cn";
import { initialState } from "@/lib/action-state";
import { formatDuration, RACE_KEYS, type RaceKey } from "@/lib/running/pace";
import { addDays, isoWeekday, LEVELS, planStart, TEMPLATES, type Level } from "@/lib/running/plans";
import { deleteRunningPlanAction, saveRunningPlanAction } from "@/server/running-actions";

export interface PlanFormValues { race: RaceKey; level: Level; raceDate: string; raceName: string; days: number[]; longDay: number; goalTimeS: number | null }

/** Vorschlag für den Wettkampftag: Sonntag nach Ablauf der Planwochen (ab nächstem Montag). */
export function defaultRaceDate(race: RaceKey, today: string) {
  const nextMonday = addDays(today, 8 - isoWeekday(today));
  return addDays(nextMonday, TEMPLATES[race].weeks * 7 - 1);
}

export function RunningPlanForm({ clientId, today, initial, afterSave }: { clientId: string | null; today: string; initial: PlanFormValues | null; afterSave: string }) {
  const { t, locale } = useT();
  const router = useRouter();
  const [state, action, pending] = useActionState(saveRunningPlanAction, initialState);
  const [race, setRace] = useState<RaceKey>(initial?.race ?? "10k");
  const [raceDate, setRaceDate] = useState(initial?.raceDate ?? defaultRaceDate("10k", today));
  const [touchedDate, setTouchedDate] = useState(!!initial);
  const [days, setDays] = useState<number[]>(initial?.days ?? [2, 4, 7]);
  const [longDay, setLongDay] = useState(initial?.longDay ?? 7);
  const [prev, setPrev] = useState(state);
  if (prev !== state) {
    setPrev(state);
    if (state.ok) router.push(afterSave);
  }

  const toggleDay = (d: number) => {
    const next = days.includes(d) ? days.filter((x) => x !== d) : days.length >= 5 ? days : [...days, d].sort((a, b) => a - b);
    setDays(next);
    if (!next.includes(longDay) && next.length) setLongDay(next[next.length - 1]);
  };
  const start = planStart(race, raceDate);
  const peak = TEMPLATES[race].long;

  return (
    <form action={action} className="space-y-5" data-testid="running-plan-form">
      {clientId && <input type="hidden" name="clientId" value={clientId} />}
      <FormError error={state.error} />
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium">{t("running.plan.form.race")}</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {RACE_KEYS.map((k) => (
            <label key={k} className={cn("flex min-h-11 cursor-pointer flex-col rounded-lg border px-3 py-2 text-sm", race === k ? "border-gold bg-gold/10" : "border-line hover:border-fg-3")}>
              <input type="radio" name="race" value={k} checked={race === k} className="sr-only"
                onChange={() => { setRace(k); if (!touchedDate) setRaceDate(defaultRaceDate(k, today)); }} />
              <span className="font-medium">{t(`running.races.${k}` as MessageKey)}</span>
              <span className="text-xs text-fg-3">{t("running.plan.templateInfo", { weeks: TEMPLATES[k].weeks })}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("running.plan.form.level")}>
          {(p) => (
            <Select {...p} name="level" defaultValue={initial?.level ?? "beginner"}>
              {LEVELS.map((l) => <option key={l} value={l}>{t(`running.levels.${l}` as MessageKey)} – {t(`running.levelHints.${l}` as MessageKey)}</option>)}
            </Select>
          )}
        </Field>
        <Field label={t("running.plan.form.raceDate")} hint={t("running.plan.form.raceDateHint", { weeks: TEMPLATES[race].weeks })}>
          {(p) => <Input {...p} type="date" name="raceDate" required value={raceDate} min={addDays(today, 7)} max={addDays(today, 400)}
            onChange={(e) => { setRaceDate(e.target.value); setTouchedDate(true); }} />}
        </Field>
        <Field label={t("running.plan.form.raceName")} optionalLabel={t("common.optional")}>
          {(p) => <Input {...p} name="raceName" maxLength={80} defaultValue={initial?.raceName ?? ""} placeholder={t("running.plan.form.raceNamePlaceholder")} />}
        </Field>
        <Field label={t("running.plan.form.goalTime")} optionalLabel={t("common.optional")} hint={t("running.plan.form.goalTimeHint")}>
          {(p) => <Input {...p} name="goalTime" inputMode="numeric" placeholder="1:55:00" defaultValue={initial?.goalTimeS ? formatDuration(initial.goalTimeS) : ""} />}
        </Field>
      </div>
      <p className="text-xs text-fg-3">
        {t("running.plan.form.weeksInfo", { weeks: TEMPLATES[race].weeks, peak: `${peak.beginner[1]}–${peak.advanced[1]}` })}
        {start < today && ` · ${t("running.plan.form.pastWarning", { date: formatDate(start, locale) })}`}
      </p>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{t("running.plan.form.days")}</legend>
        <p className="text-xs text-fg-3">{t("running.plan.form.daysHint")}</p>
        <div className="flex flex-wrap gap-2">
          {[1, 2, 3, 4, 5, 6, 7].map((d) => (
            <label key={d} className={cn("grid h-11 w-12 cursor-pointer place-items-center rounded-lg border text-sm", days.includes(d) ? "border-gold bg-gold/10 font-medium" : "border-line text-fg-2 hover:border-fg-3")}>
              <input type="checkbox" name="days" value={d} checked={days.includes(d)} onChange={() => toggleDay(d)} className="sr-only" />
              {t(`running.weekdays.${d}` as MessageKey)}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label={t("running.plan.form.longDay")}>
        {(p) => (
          <Select {...p} name="longDay" value={longDay} onChange={(e) => setLongDay(Number(e.target.value))}>
            {days.map((d) => <option key={d} value={d}>{t(`running.weekdaysLong.${d}` as MessageKey)}</option>)}
          </Select>
        )}
      </Field>
      <p className="text-xs text-fg-3">{t("running.plan.disclaimer")}</p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {initial ? (
          <ConfirmButton label={t("running.plan.form.delete")} question={t("running.plan.form.deleteConfirm")} onConfirm={async () => {
            const fd = new FormData();
            if (clientId) fd.set("clientId", clientId);
            await deleteRunningPlanAction(fd);
            router.push(afterSave);
            router.refresh();
          }} />
        ) : <span />}
        <Button type="submit" loading={pending} disabled={days.length < 3}>{t("running.plan.form.save")}</Button>
      </div>
    </form>
  );
}
