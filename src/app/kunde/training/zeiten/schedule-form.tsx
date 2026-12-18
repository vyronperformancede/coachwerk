"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input } from "@/components/ui/form";
import { cn } from "@/components/ui/cn";
import { deleteTrainingScheduleAction, saveTrainingScheduleAction } from "@/server/s-training-actions";

export interface ScheduleValue { weekdays: number[]; time: string; minutes: number; inFeed: boolean }

/** Trainingstage, Uhrzeit und Dauer für das Kalender-Abo. */
export function ScheduleForm({ initial, exists }: { initial: ScheduleValue; exists: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [msg, setMsg] = useState<{ ok: boolean; key: MessageKey } | null>(null);
  const [pending, start] = useTransition();
  const toggle = (d: number) => setV((x) => ({ ...x, weekdays: x.weekdays.includes(d) ? x.weekdays.filter((y) => y !== d) : [...x.weekdays, d].sort() }));
  const save = () => start(async () => {
    const r = await saveTrainingScheduleAction(v);
    setMsg(r.ok ? { ok: true, key: "sTraining.schedule.saved" } : { ok: false, key: r.error as MessageKey });
    if (r.ok) router.refresh();
  });
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save(); }} data-testid="schedule-form">
      <fieldset>
        <legend className="mb-2 text-sm font-medium">{t("sTraining.schedule.weekdays")}</legend>
        <div className="grid grid-cols-7 gap-1">
          {[0, 1, 2, 3, 4, 5, 6].map((d) => (
            <button key={d} type="button" aria-pressed={v.weekdays.includes(d)} onClick={() => toggle(d)}
              className={cn("min-h-11 rounded-lg border text-sm", v.weekdays.includes(d) ? "border-gold bg-gold text-on-gold" : "border-line text-fg-2 hover:border-gold")}>
              {t(`training.weekdaysShort.${d}` as MessageKey)}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("sTraining.schedule.time")}>
          {(f) => <Input {...f} type="time" value={v.time} onChange={(e) => setV({ ...v, time: e.target.value })} required />}
        </Field>
        <Field label={t("sTraining.schedule.minutes")}>
          {(f) => <Input {...f} type="number" inputMode="numeric" min={10} max={240} step={5} value={v.minutes} onChange={(e) => setV({ ...v, minutes: Number(e.target.value) || 0 })} required />}
        </Field>
      </div>
      <Checkbox label={t("sTraining.schedule.inFeed")} checked={v.inFeed} onChange={(e) => setV({ ...v, inFeed: e.target.checked })} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending || !v.weekdays.length} data-testid="schedule-save">{t("sTraining.schedule.save")}</Button>
        {exists && (
          <Button type="button" variant="ghost" disabled={pending}
            onClick={() => start(async () => { const r = await deleteTrainingScheduleAction(); if (r.ok) { setMsg(null); router.refresh(); } })}>
            {t("sTraining.schedule.delete")}
          </Button>
        )}
      </div>
      {msg && <p className={msg.ok ? "text-sm text-success" : "text-sm text-danger"} role="status">{t(msg.key)}</p>}
    </form>
  );
}
