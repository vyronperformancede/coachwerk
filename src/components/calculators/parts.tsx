"use client";
import { useState, type ReactNode } from "react";
import { Field, Input } from "@/components/ui/form";
import { cn } from "@/components/ui/cn";
import { useT } from "@/i18n/client";
import { formatNumber } from "@/i18n/format";
import { calcLimits, parseInput, type LimitKey } from "@/lib/calculators";

/** Zahleneingabe mit Einheit; Bereichsfehler erst nach dem Verlassen des Feldes. */
export function NumberField({
  label, unit, value, onChange, limit, hint, optional,
}: {
  label: string; unit: string; value: string; onChange: (v: string) => void; limit: LimitKey; hint?: string; optional?: boolean;
}) {
  const { t, locale } = useT();
  const [touched, setTouched] = useState(false);
  const invalid = touched && value.trim() !== "" && parseInput(value, limit) == null;
  const { min, max } = calcLimits[limit];
  return (
    <Field label={label} hint={hint} optionalLabel={optional ? t("calculators.fields.optional") : undefined}
      error={invalid ? t("calculators.range", { min: formatNumber(min, locale, 1), max: formatNumber(max, locale, 1) }) : undefined}>
      {(p) => (
        <div className="relative">
          <Input {...p} type="text" inputMode="decimal" autoComplete="off" value={value} className="pr-14 tabular-nums"
            onChange={(e) => onChange(e.target.value)} onBlur={() => setTouched(true)} />
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-fg-3">{unit}</span>
        </div>
      )}
    </Field>
  );
}

/** Auswahl als Schaltflächengruppe (Radio-Semantik, per Tastatur bedienbar). */
export function Segmented<V extends string>({
  label, value, options, onChange, columns,
}: {
  label: string; value: V; options: { value: V; label: string; hint?: string }[]; onChange: (v: V) => void; columns?: string;
}) {
  return (
    <fieldset className="space-y-1.5">
      <legend className="mb-1.5 block text-sm font-medium text-fg">{label}</legend>
      <div className={cn("grid gap-2", columns ?? "grid-cols-2")}>
        {options.map((o) => (
          <label key={o.value}
            className={cn("flex min-h-11 cursor-pointer flex-col justify-center rounded-lg border px-3 py-2 text-sm transition-colors focus-within:ring-2 focus-within:ring-gold/50",
              value === o.value ? "border-gold bg-gold/10 text-fg" : "border-line bg-bg-2 text-fg-2 hover:border-fg-3")}>
            <input type="radio" className="sr-only" name={label} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
            <span className="font-medium">{o.label}</span>
            {o.hint && <span className="text-xs text-fg-3">{o.hint}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Ergebnisbereich: Platzhalter, solange Eingaben fehlen; Änderungen werden Screenreadern angesagt. */
export function ResultPanel({ title, ready, children }: { title: string; ready: boolean; children: ReactNode }) {
  const { t } = useT();
  return (
    <section aria-live="polite" className="rounded-[var(--radius-card)] border border-gold/40 bg-surface p-5 lg:sticky lg:top-24">
      <h2 className="text-sm font-medium uppercase tracking-wider text-gold">{title}</h2>
      {ready ? <div className="mt-4">{children}</div> : <p className="mt-4 text-sm text-fg-2">{t("calculators.incomplete")}</p>}
      <p className="mt-5 border-t border-line pt-3 text-xs text-fg-3">{t("calculators.privacy")}</p>
    </section>
  );
}

export function Stat({ label, value, unit, hint, big }: { label: string; value: string; unit?: string; hint?: string; big?: boolean }) {
  return (
    <div>
      <p className="text-sm text-fg-2">{label}</p>
      <p className={cn("font-semibold tabular-nums text-fg", big ? "text-4xl" : "text-2xl")}>
        {value}{unit && <span className="ml-1 text-base font-normal text-fg-2">{unit}</span>}
      </p>
      {hint && <p className="text-xs text-fg-3">{hint}</p>}
    </div>
  );
}

export function CalculatorLayout({ form, result }: { form: ReactNode; result: ReactNode }) {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_minmax(0,24rem)]">
      <form className="space-y-5 rounded-[var(--radius-card)] border border-line bg-surface p-5" onSubmit={(e) => e.preventDefault()} noValidate>{form}</form>
      {result}
    </div>
  );
}
