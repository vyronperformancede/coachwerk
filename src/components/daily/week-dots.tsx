import type { MessageKey, TranslateFn } from "@/i18n/translate";
import { isDone, isDueOn, weekProgress, type HabitDef, type LogMap } from "@/lib/habits";
import { cn } from "@/components/ui/cn";

/** Wochenansicht einer Gewohnheit (Mo–So) mit Text-Alternativen; ohne Wertung. */
export function WeekDots({ habit, logs, today, t }: { habit: HabitDef; logs: LogMap; today: string; t: TranslateFn }) {
  const { days } = weekProgress(habit, logs, today);
  return (
    <ol className="flex gap-1" aria-label={t("habits.thisWeek")}>
      {days.map((d, i) => {
        const due = isDueOn(habit, d);
        const done = isDone(habit, logs.get(d));
        const day = t(`habits.weekdayShort.${i}` as MessageKey);
        const label = done ? t("habits.dayDone", { day }) : due ? t("habits.dayOpen", { day }) : t("habits.dayNotDue", { day });
        return (
          <li key={d} title={label} aria-label={label}
            className={cn("flex size-7 items-center justify-center rounded-full border text-[10px]",
              done ? "border-gold bg-gold text-on-gold" : due ? "border-line text-fg-2" : "border-transparent text-fg-3/50",
              d === today && "ring-1 ring-fg-3")}>
            {day.slice(0, 2)}
          </li>
        );
      })}
    </ol>
  );
}
