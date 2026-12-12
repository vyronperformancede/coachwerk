"use client";

import { useOptimistic, useState, useTransition } from "react";
import { Check } from "lucide-react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { cn } from "@/components/ui/cn";
import { logHabitAction } from "@/server/daily-actions";

/** Heute abhaken (Abhaken) oder Wert eintragen (Zielwert). Optimistisch, ohne Wertung. */
export function HabitToday({ habitId, title, kind, target, unit, date, value }: {
  habitId: string; title: string; kind: "check" | "count"; target: number | null; unit: string | null; date: string; value: number | null;
}) {
  const { t } = useT();
  const [optimistic, setOptimistic] = useOptimistic(value);
  const [input, setInput] = useState(value === null ? "" : String(value));
  const [error, setError] = useState(false);
  const [pending, start] = useTransition();
  const save = (v: number | null) => start(async () => {
    setOptimistic(v);
    setError(false);
    const res = await logHabitAction(habitId, date, v);
    if (!res.ok) setError(true);
  });

  if (kind === "check") {
    const done = (optimistic ?? 0) > 0;
    return (
      <button type="button" onClick={() => save(done ? null : 1)} aria-pressed={done} aria-label={`${title}: ${done ? t("habits.undo") : t("habits.markDone")}`}
        className={cn("flex size-12 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
          done ? "border-gold bg-gold text-on-gold" : "border-line text-fg-3 hover:border-gold/60", pending && "opacity-70")}>
        <Check className="size-6" aria-hidden />
      </button>
    );
  }
  const done = optimistic !== null && target !== null && optimistic >= target;
  return (
    <form className="flex shrink-0 flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); save(input === "" ? null : Number(input)); }}>
      <label htmlFor={`hv-${habitId}`} className="sr-only">{title}: {t("habits.value")}</label>
      {/* Feste Breite über den Wrapper: das Eingabefeld selbst ist w-full */}
      <span className="w-28">
        <Input id={`hv-${habitId}`} type="number" inputMode="decimal" min={0} step="any" value={input} onChange={(e) => setInput(e.target.value)}
          className={cn("h-11", done && "border-gold")} />
      </span>
      {unit && <span className="text-sm text-fg-2">{unit}</span>}
      <Button type="submit" size="sm" variant={done ? "secondary" : "primary"} loading={pending}>{t("common.save")}</Button>
      {error && <span role="alert" className="text-xs text-danger">{t("errors.generic")}</span>}
    </form>
  );
}
