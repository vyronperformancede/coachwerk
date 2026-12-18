"use client";
import { useMemo, useState } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { formatMoney } from "@/i18n/format";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { packagePrice, type PriceInput } from "@/lib/coach-tools/package-price";

const FIELDS: { key: keyof PriceInput; label: MessageKey; min: number; max: number; step: number }[] = [
  { key: "targetIncome", label: "coachTools.price.income", min: 0, max: 50000, step: 100 },
  { key: "hoursPerWeek", label: "coachTools.price.hours", min: 1, max: 80, step: 1 },
  { key: "minutesPerClient", label: "coachTools.price.minutes", min: 5, max: 600, step: 5 },
  { key: "fixedCosts", label: "coachTools.price.costs", min: 0, max: 20000, step: 10 },
  { key: "reservePct", label: "coachTools.price.reserve", min: 0, max: 60, step: 1 },
  { key: "feePct", label: "coachTools.price.fee", min: 0, max: 15, step: 0.1 },
];

/** M15: Paketpreis-Rechner. Ergebnis oben bzw. rechts mitlaufend, Eingaben darunter. Rechnet nur im Browser. */
export function PriceCalculator({ realMinutes }: { realMinutes: number | null }) {
  const { t, locale } = useT();
  const [v, setV] = useState<PriceInput>({ targetIncome: 3000, hoursPerWeek: 20, minutesPerClient: 45, fixedCosts: 150, reservePct: 30, feePct: 3 });
  const r = useMemo(() => packagePrice(v), [v]);
  const eur = (n: number) => formatMoney(Math.round(n * 100), locale, "EUR", { maximumFractionDigits: 0, minimumFractionDigits: 0 });
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_340px] lg:items-start">
      <aside className="lg:sticky lg:top-4 lg:order-2" data-testid="price-result">
        <Card>
          <CardHeader title={t("coachTools.price.price")} />
          <CardBody className="space-y-3">
            <p className="text-3xl font-semibold tabular-nums text-gold">{eur(r.monthlyPrice)}</p>
            <p className="text-sm text-fg-2">{t("coachTools.price.hourly", { amount: eur(r.hourlyRate) })}</p>
            <ul className="space-y-1 text-sm text-fg-2">
              <li>{t("coachTools.price.capacity", { n: r.capacity })}</li>
              <li>{t("coachTools.price.planned", { n: r.plannedClients })}</li>
              <li>{t("coachTools.price.revenue", { amount: eur(r.revenueNeeded) })}</li>
            </ul>
            <div>
              <p className="mb-1 text-xs font-medium uppercase tracking-wider text-fg-3">{t("coachTools.price.packages")}</p>
              <ul className="divide-y divide-line rounded-lg border border-line text-sm">
                {r.packages.map((p) => (
                  <li key={p.months} className="flex items-center justify-between gap-3 px-3 py-2">
                    <span>
                      <span className="block">{t(`coachTools.price.m${p.months}` as MessageKey)}</span>
                      {p.discountPct > 0 && <span className="block text-xs text-fg-3">{t("coachTools.price.discount", { p: p.discountPct })}</span>}
                    </span>
                    <span className="text-right">
                      <span className="block font-medium tabular-nums">{eur(p.monthly)}</span>
                      {p.months > 1 && <span className="block text-xs text-fg-3">{t("coachTools.price.total", { amount: eur(p.total) })}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </CardBody>
        </Card>
      </aside>
      <Card className="lg:order-1">
        <CardBody className="space-y-4">
          <p className="text-sm text-fg-2" data-testid="price-real">
            {realMinutes != null ? t("coachTools.price.minutesReal", { n: realMinutes }) : t("coachTools.price.minutesNone")}
            {realMinutes != null && realMinutes !== v.minutesPerClient && (
              <Button type="button" size="sm" variant="secondary" className="ml-2 mt-1" onClick={() => setV({ ...v, minutesPerClient: realMinutes })}>{t("coachTools.price.useReal")}</Button>
            )}
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            {FIELDS.map((f) => (
              <label key={f.key} className="block text-sm">
                <span className="mb-1 block text-fg-2">{t(f.label)}</span>
                <Input type="number" inputMode="decimal" min={f.min} max={f.max} step={f.step} value={v[f.key]} data-testid={`price-${f.key}`}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    setV({ ...v, [f.key]: Number.isFinite(n) ? Math.min(f.max, Math.max(0, n)) : 0 });
                  }} />
              </label>
            ))}
          </div>
          <p className="text-xs text-fg-3">{t("coachTools.price.note")}</p>
        </CardBody>
      </Card>
    </div>
  );
}
