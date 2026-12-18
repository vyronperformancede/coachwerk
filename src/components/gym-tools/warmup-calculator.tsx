"use client";

import { useMemo, useState } from "react";
import { useT } from "@/i18n/client";
import { formatNumber } from "@/i18n/format";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import { warmupSets, type WarmupSet } from "@/lib/workout/warmup";

const BARS = [20, 15, 10, 0] as const;
const STORAGE_KEY = "cw-warmup-bar";

/** Aufwärm-Rechner: Arbeitsgewicht → Aufwärmsätze, optional direkt ins Training übernehmen. */
export function WarmupCalculator({ initialKg, defaultBar = 20, onApply }: { initialKg?: number | null; defaultBar?: number; onApply?: (sets: WarmupSet[]) => void }) {
  const { t, locale } = useT();
  const [work, setWork] = useState(() => { const v = initialKg && initialKg > 0 ? String(initialKg) : "60"; return locale === "en" ? v : v.replace(".", ","); });
  const [bar, setBar] = useState<number>(() => {
    if (typeof window === "undefined") return defaultBar;
    const v = Number(window.localStorage.getItem(STORAGE_KEY));
    return (BARS as readonly number[]).includes(v) && window.localStorage.getItem(STORAGE_KEY) !== null ? v : defaultBar;
  });
  const kg = parseFloat(work.replace(",", "."));
  const sets = useMemo(() => (Number.isFinite(kg) && kg > 0 && kg <= 1000 ? warmupSets(kg, bar) : []), [kg, bar]);
  const pickBar = (b: number) => {
    setBar(b);
    try { window.localStorage.setItem(STORAGE_KEY, String(b)); } catch { /* privat/voll */ }
  };

  return (
    <div className="space-y-4" data-testid="warmup-calculator">
      <p className="text-sm text-fg-2">{t("gymTools.warmup.lead")}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block min-w-0 space-y-1 text-sm">
          <span className="text-fg-2">{t("gymTools.warmup.work")}</span>
          <input inputMode="decimal" value={work} data-testid="warmup-work" onChange={(e) => /^\d{0,4}([.,]\d{0,2})?$/.test(e.target.value) && setWork(e.target.value)}
            className="h-11 w-full rounded-lg border border-line bg-bg-2 px-3 text-base tabular-nums text-fg focus:border-gold focus:outline-none" />
        </label>
        <label className="block min-w-0 space-y-1 text-sm">
          <span className="text-fg-2">{t("gymTools.warmup.bar")}</span>
          <Select value={bar} onChange={(e) => pickBar(Number(e.target.value))}>
            {BARS.map((b) => <option key={b} value={b}>{t(`gymTools.warmup.bars.${b}`)}</option>)}
          </Select>
        </label>
      </div>
      {sets.length ? (
        <ol className="space-y-1.5" data-testid="warmup-sets">
          {sets.map((s, i) => (
            <li key={i} className="flex items-center gap-3 rounded-lg border border-line bg-bg-2 px-3 py-2 text-sm">
              <span className="w-6 text-fg-3">{i + 1}.</span>
              <span className="font-medium tabular-nums">{t("gymTools.warmup.set", { kg: formatNumber(s.kg, locale, 1), reps: s.reps })}</span>
            </li>
          ))}
          <li className="flex items-center gap-3 rounded-lg border border-gold/50 bg-gold/10 px-3 py-2 text-sm">
            <span className="w-6 text-gold">→</span>
            <span className="font-semibold tabular-nums text-gold">{formatNumber(kg, locale, 1)} kg</span>
          </li>
        </ol>
      ) : <p className="text-sm text-fg-3">{t("gymTools.warmup.none")}</p>}
      <p className="text-xs text-fg-3">{t("gymTools.warmup.hint")}</p>
      {onApply && sets.length > 0 && (
        <Button className="w-full" data-testid="warmup-apply" onClick={() => onApply(sets)}>{t("gymTools.warmup.apply")}</Button>
      )}
    </div>
  );
}
