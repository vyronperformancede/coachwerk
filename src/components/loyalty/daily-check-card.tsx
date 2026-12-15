"use client";
import { useState, useTransition } from "react";
import { Angry, Frown, Laugh, Meh, Smile, type LucideIcon } from "lucide-react";
import { useT } from "@/i18n/client";
import { cn } from "@/components/ui/cn";
import { DAILY_KINDS, DAILY_LEVELS, type DailyKind, type DailyValues } from "@/lib/loyalty/daily-check";
import { setDailyCheckAction } from "@/server/daily-check";

const FACES: Record<number, LucideIcon> = { 1: Angry, 2: Frown, 3: Meh, 4: Smile, 5: Laugh };

/** Startseite: Stimmung, Energie und Schlaf mit je einem Tipp (nochmal tippen = entfernen). */
export function DailyCheckCard({ initial }: { initial: DailyValues }) {
  const { t } = useT();
  const [values, setValues] = useState<DailyValues>(initial);
  const [error, setError] = useState(false);
  const [, start] = useTransition();
  const done = DAILY_KINDS.every((k) => values[k] != null);

  function pick(kind: DailyKind, level: number) {
    const next = values[kind] === level ? null : level;
    const prev = values;
    setValues({ ...values, [kind]: next });
    setError(false);
    start(async () => {
      const r = await setDailyCheckAction(kind, next);
      if (!r.ok) { setValues(prev); setError(true); }
    });
  }

  return (
    <section className="rounded-[var(--radius-card)] border border-line bg-surface p-4" data-testid="daily-check" aria-labelledby="daily-check-title">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="daily-check-title" className="font-semibold">{t("loyalty.daily.title")}</h2>
        <span className="text-xs text-fg-3" aria-live="polite">{done ? t("loyalty.daily.done") : t("loyalty.daily.hint")}</span>
      </div>
      <div className="mt-3 space-y-3">
        {DAILY_KINDS.map((kind) => (
          <div key={kind} className="flex items-center justify-between gap-2">
            <span className="w-20 shrink-0 text-sm text-fg-2">{t(`loyalty.daily.kinds.${kind}`)}</span>
            <div role="radiogroup" aria-label={t(`loyalty.daily.kinds.${kind}`)} className="flex flex-1 justify-end gap-1.5 sm:gap-2">
              {DAILY_LEVELS.map((level) => {
                const Icon = FACES[level];
                const active = values[kind] === level;
                return (
                  <button key={level} type="button" role="radio" aria-checked={active}
                    aria-label={`${t(`loyalty.daily.kinds.${kind}`)}: ${t(`loyalty.daily.levels.l${level}` as "loyalty.daily.levels.l1")}`}
                    onClick={() => pick(kind, level)} data-testid={`daily-${kind}-${level}`}
                    className={cn("flex size-10 items-center justify-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-gold sm:size-11",
                      active ? "border-gold bg-gold/15 text-gold" : "border-line text-fg-3 hover:border-gold/60 hover:text-fg")}>
                    <Icon className="size-5" aria-hidden />
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      {error && <p className="mt-2 text-sm text-danger" role="alert">{t("errors.generic")}</p>}
    </section>
  );
}
