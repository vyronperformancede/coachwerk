"use client";

import { Field, Input } from "@/components/ui/form";

/** Optionales Zahlenfeld als Text (Komma erlaubt), Wert als String im Zustand. */
export function NumField({ label, value, onChange, testId }: { label: string; value: string; onChange: (v: string) => void; testId?: string }) {
  return (
    <Field label={label}>
      {(p) => <Input {...p} inputMode="decimal" value={value} data-testid={testId} onChange={(e) => onChange(e.target.value)} />}
    </Field>
  );
}

export const toNum = (s: string): number | null => {
  const t = s.trim().replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};
export const fromNum = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n).replace(".", ","));
