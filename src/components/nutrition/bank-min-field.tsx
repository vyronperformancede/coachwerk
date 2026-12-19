"use client";

import { useT } from "@/i18n/client";
import { formatNumber } from "@/i18n/format";
import { cn } from "@/components/ui/cn";
import { Input } from "@/components/ui/form";
import { BANK_DAY_MIN, BANK_MIN_RANGE, BANK_MIN_UNITS, bankDayMin, convertBankMin, type BankMinUnit } from "@/lib/nutrition/smart";

export interface BankMinValue { unit: BankMinUnit; value: number | null }

/**
 * Untergrenze je Tag fürs Wochenkonto: Umschalter Prozent/kcal (wie bei den Makrozielen) und Zahl.
 * Leer = Standard (60 % des Tagesziels). Wird von Kunde (Einstellungen) und Coach (Kundenakte) genutzt.
 */
export function BankMinField({ value, goal, disabled, onChange, idPrefix = "bank-min" }: {
  value: BankMinValue; goal: number | null; disabled?: boolean; onChange: (v: BankMinValue) => void; idPrefix?: string;
}) {
  const { t, locale } = useT();
  const [lo, hi] = BANK_MIN_RANGE[value.unit];
  const placeholder = value.unit === "pct" ? String(BANK_DAY_MIN * 100) : goal ? String(bankDayMin(goal, "pct", null)) : "";
  const effective = goal ? bankDayMin(goal, value.unit, value.value) : null;
  const pickUnit = (u: BankMinUnit) => { if (u !== value.unit) onChange({ unit: u, value: convertBankMin(goal, value.unit, u, value.value) }); };
  return (
    <div className="space-y-2" data-testid={idPrefix}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={`${idPrefix}-input`} className="text-sm text-fg-2">{t("smart.nutrition.bankMin.label")}</label>
        <div role="group" aria-label={t("smart.nutrition.bankMin.unitLabel")} className="inline-flex rounded-lg bg-surface-2 p-0.5 text-sm">
          {BANK_MIN_UNITS.map((u) => (
            <button key={u} type="button" aria-pressed={value.unit === u} disabled={disabled} onClick={() => pickUnit(u)} data-testid={`${idPrefix}-unit-${u}`}
              className={cn("min-h-10 min-w-20 rounded-md px-3 font-medium disabled:opacity-60", value.unit === u ? "bg-gold text-black" : "text-fg-2 hover:text-fg")}>
              {t(u === "pct" ? "smart.nutrition.macroUnit.percent" : "smart.nutrition.bankMin.kcal")}
            </button>
          ))}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Input id={`${idPrefix}-input`} type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off" disabled={disabled}
          className="w-28 text-center tabular-nums" placeholder={placeholder} data-testid={`${idPrefix}-input`}
          value={value.value == null ? "" : String(value.value)}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => {
            const digits = e.target.value.replace(/[^0-9]/g, "").slice(0, 4);
            onChange({ unit: value.unit, value: digits === "" ? null : Number(digits) });
          }} />
        <span className="text-sm text-fg-2">{value.unit === "pct" ? t("smart.nutrition.bankMin.pctSuffix") : "kcal"}</span>
      </div>
      <p className="text-xs text-fg-3" data-testid={`${idPrefix}-hint`}>
        {[
          value.value == null ? t("smart.nutrition.bankMin.default") : null,
          effective != null && value.unit === "pct" ? t("smart.nutrition.bankMin.equivKcal", { kcal: formatNumber(effective, locale) }) : null,
          effective != null && value.unit === "kcal" && goal ? t("smart.nutrition.bankMin.equivPct", { pct: Math.round((effective / goal) * 100) }) : null,
          t("smart.nutrition.bankMin.range", { min: formatNumber(lo, locale), max: formatNumber(hi, locale), unit: value.unit === "pct" ? "%" : "kcal" }),
        ].filter(Boolean).join(" ")}
      </p>
    </div>
  );
}

/** Liegt der Wert im erlaubten Bereich (oder leer = Standard)? */
export const bankMinValid = (v: BankMinValue) => v.value == null || (v.value >= BANK_MIN_RANGE[v.unit][0] && v.value <= BANK_MIN_RANGE[v.unit][1]);
