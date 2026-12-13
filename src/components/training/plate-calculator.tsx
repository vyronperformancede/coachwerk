"use client";

import { useEffect, useMemo, useState } from "react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { BAR_WEIGHTS, calculatePlates, PLATE_SIZES } from "@/lib/workout/plates";

const STORAGE_KEY = "cw-plate-calculator";
// Farben angelehnt an übliche Hantelscheiben (nur Darstellung)
const PLATE_STYLE: Record<number, string> = {
  25: "bg-red-600 h-28", 20: "bg-blue-600 h-28", 15: "bg-yellow-500 h-24", 10: "bg-green-600 h-20",
  5: "bg-zinc-200 h-16", 2.5: "bg-zinc-800 h-14 border border-zinc-500", 1.25: "bg-zinc-400 h-12", 0.5: "bg-zinc-500 h-10",
};
const fmt = (n: number, locale: string) => n.toLocaleString(locale, { maximumFractionDigits: 2 });

/** Scheiben-Rechner: Zielgewicht → Scheiben pro Seite (Stange, Verschlüsse und vorhandene Scheiben wählbar). */
export function PlateCalculator({ initialKg, onUse }: { initialKg?: number | null; onUse?: (kg: number) => void }) {
  const { t, locale } = useT();
  const [target, setTarget] = useState(initialKg && initialKg > 0 ? String(initialKg) : "60");
  const [bar, setBar] = useState<number>(20);
  const [collars, setCollars] = useState(false);
  const [available, setAvailable] = useState<number[]>([...PLATE_SIZES].filter((p) => p !== 0.5));

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const s = JSON.parse(raw) as { bar?: number; collars?: boolean; available?: number[] };
      /* eslint-disable react-hooks/set-state-in-effect -- einmaliges Laden aus localStorage nach dem Mounten */
      if (typeof s.bar === "number" && (BAR_WEIGHTS as readonly number[]).includes(s.bar)) setBar(s.bar);
      if (typeof s.collars === "boolean") setCollars(s.collars);
      if (Array.isArray(s.available)) setAvailable(s.available.filter((p) => (PLATE_SIZES as readonly number[]).includes(p)));
      /* eslint-enable react-hooks/set-state-in-effect */
    } catch { /* ungültige Daten ignorieren */ }
  }, []);
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ bar, collars, available })); } catch { /* privat/voll */ }
  }, [bar, collars, available]);

  const kg = parseFloat(target.replace(",", "."));
  const result = useMemo(() => (Number.isFinite(kg) && kg > 0 && kg <= 1000 ? calculatePlates(kg, bar, available, collars) : null), [kg, bar, available, collars]);

  return (
    <div className="space-y-4" data-testid="plate-calculator">
      <p className="text-sm text-fg-2">{t("trainingTools.plates.lead")}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block min-w-0 space-y-1 text-sm">
          <span className="text-fg-2">{t("trainingTools.plates.target")}</span>
          <input inputMode="decimal" value={target} onChange={(e) => /^\d{0,4}([.,]\d{0,2})?$/.test(e.target.value) && setTarget(e.target.value)}
            className="h-11 w-full rounded-lg border border-line bg-bg-2 px-3 text-base tabular-nums text-fg focus:border-gold focus:outline-none" />
        </label>
        <label className="block min-w-0 space-y-1 text-sm">
          <span className="text-fg-2">{t("trainingTools.plates.bar")}</span>
          <select value={bar} onChange={(e) => setBar(Number(e.target.value))}
            className="h-11 w-full rounded-lg border border-line bg-bg-2 px-3 text-base text-fg focus:border-gold focus:outline-none">
            {BAR_WEIGHTS.map((b) => <option key={b} value={b}>{t(`trainingTools.plates.bars.${b}`)}</option>)}
          </select>
        </label>
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm text-fg-2">{t("trainingTools.plates.available")}</legend>
        <div className="flex flex-wrap gap-2">
          {PLATE_SIZES.map((p) => {
            const on = available.includes(p);
            return (
              <button key={p} type="button" aria-pressed={on}
                onClick={() => setAvailable((a) => (on ? a.filter((x) => x !== p) : [...a, p]))}
                className={cn("min-h-11 min-w-14 rounded-lg border px-3 text-sm tabular-nums", on ? "border-gold bg-gold/15 text-gold" : "border-line text-fg-3")}>
                {fmt(p, locale)}
              </button>
            );
          })}
        </div>
      </fieldset>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" checked={collars} onChange={(e) => setCollars(e.target.checked)} className="size-5 accent-[var(--cw-accent)]" />
        {t("trainingTools.plates.collars")}
      </label>

      {result && (
        <div className="space-y-3 rounded-xl border border-line bg-surface-2 p-4" role="status" aria-live="polite">
          <p className="text-sm font-medium text-fg-2">{t("trainingTools.plates.perSide")}</p>
          {result.belowBar ? <p className="text-sm text-warning">{t("trainingTools.plates.belowBar")}</p>
            : result.perSide.length === 0 ? <p className="text-sm text-fg-2">{t("trainingTools.plates.empty")}</p> : (
            <>
              <div className="flex min-w-0 items-center gap-1 overflow-hidden" aria-hidden>
                {/* Stangenende: Griff, Anschlag, Scheiben (schwerste innen), Hülse */}
                <div className="h-2 min-w-4 flex-1 rounded-l bg-zinc-500" />
                <div className="h-8 w-2 shrink-0 rounded-sm bg-zinc-300" />
                {result.perSide.map((p, i) => (
                  <div key={i} className={cn("w-3 shrink-0 rounded-sm sm:w-4", PLATE_STYLE[p] ?? "h-10 bg-zinc-500")} />
                ))}
                <div className="h-4 w-10 shrink-0 rounded-r bg-zinc-400" />
              </div>
              <p className="text-lg font-semibold tabular-nums">{result.perSide.map((p) => t("trainingTools.plates.plateLabel", { weight: fmt(p, locale) })).join(" + ")}</p>
            </>
          )}
          <p className="text-sm tabular-nums text-fg-2">{t("trainingTools.plates.loaded", { total: fmt(result.total, locale) })}</p>
          {!result.exact && !result.belowBar && (
            <p className="text-sm text-warning">{t("trainingTools.plates.notExact", { target: fmt(kg, locale), total: fmt(result.total, locale) })}</p>
          )}
          {onUse && !result.belowBar && <Button size="sm" data-testid="plates-use" onClick={() => onUse(result.total)}>{t("trainingTools.plates.use")}</Button>}
        </div>
      )}
    </div>
  );
}
