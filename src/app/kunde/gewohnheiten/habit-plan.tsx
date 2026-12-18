"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Link2, Zap } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { wouldCycle, type HabitPlan } from "@/lib/habit-chains";
import { saveHabitPlanAction } from "./actions";

/** N8/N9: Wenn-Dann-Plan einer Gewohnheit anzeigen und bearbeiten. */
export function HabitPlanEditor({ habit, plan, others, plans }: {
  habit: { id: string; title: string }; plan: HabitPlan | null;
  others: { id: string; title: string }[]; plans: HabitPlan[];
}) {
  const { t } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [cue, setCue] = useState(plan?.cue ?? "");
  const [after, setAfter] = useState(plan?.after_habit_id ?? "");
  const [open, setOpen] = useState(false);
  const prev = others.find((o) => o.id === plan?.after_habit_id);
  const save = (c: string, a: string) => start(async () => {
    setError(null);
    const r = await saveHabitPlanAction({ habitId: habit.id, cue: c.trim() || null, afterId: a || null });
    if (!r.ok) setError(r.error); else { setOpen(false); router.refresh(); }
  });
  const label = plan?.cue ? t("smart.habits.plan", { cue: plan.cue, habit: habit.title })
    : prev ? t("smart.habits.afterPlan", { prev: prev.title, habit: habit.title }) : null;
  return (
    <div className="space-y-2" data-testid="habit-plan">
      {label && (
        <p className="flex items-start gap-2 rounded-lg border border-gold/40 bg-gold/5 p-2 text-sm" data-testid="habit-plan-text">
          {plan?.cue ? <Zap className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden /> : <Link2 className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden />}
          <span>{label}{plan?.cue && prev ? ` · ${t("smart.habits.afterPlan", { prev: prev.title, habit: habit.title })}` : ""}</span>
        </p>
      )}
      {!open ? (
        <button type="button" className="text-sm text-gold underline-offset-2 hover:underline" onClick={() => setOpen(true)} data-testid="habit-plan-open">
          {label ? t("smart.habits.edit") : t("smart.habits.add")}
        </button>
      ) : (
        <form className="space-y-3 rounded-lg border border-line p-3" onSubmit={(e) => { e.preventDefault(); save(cue, after); }}>
          <p className="text-sm font-medium">{t("smart.habits.planTitle")}</p>
          <p className="text-xs text-fg-3">{t("smart.habits.planLead")}</p>
          <label className="block space-y-1 text-sm"><span className="text-fg-2">{t("smart.habits.cue")}</span>
            <Input value={cue} maxLength={160} placeholder={t("smart.habits.cuePlaceholder")} onChange={(e) => setCue(e.target.value)} data-testid="habit-plan-cue" /></label>
          {others.length > 0 && (
            <label className="block space-y-1 text-sm"><span className="text-fg-2">{t("smart.habits.after")}</span>
              <Select value={after} onChange={(e) => setAfter(e.target.value)} data-testid="habit-plan-after">
                <option value="">{t("smart.habits.afterNone")}</option>
                {others.map((o) => <option key={o.id} value={o.id} disabled={wouldCycle(habit.id, o.id, plans)}>{o.title}</option>)}
              </Select></label>
          )}
          {error && <p className="text-sm text-danger" role="alert">{t(error as MessageKey)}</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" disabled={pending || (!cue.trim() && !after)} data-testid="habit-plan-save">{t("smart.habits.save")}</Button>
            {plan && <Button size="sm" variant="ghost" disabled={pending} onClick={() => save("", "")}>{t("smart.habits.remove")}</Button>}
          </div>
        </form>
      )}
    </div>
  );
}
