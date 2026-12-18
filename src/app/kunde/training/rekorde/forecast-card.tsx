"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Target, Trash2 } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/form";
import { removeStrengthTargetAction, saveStrengthTargetAction } from "../kompass/actions";

export interface ForecastView { exerciseId: string; name: string; target: number; headline: string; detail: string | null; pct: number; reached: boolean }

/** M7: Kraft-Prognose mit Zielgewicht je Übung. */
export function ForecastCard({ items, options }: { items: ForecastView[]; options: { id: string; name: string }[] }) {
  const { t } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const free = options.filter((o) => !items.some((i) => i.exerciseId === o.id));
  const [ex, setEx] = useState(free[0]?.id ?? "");
  const [kg, setKg] = useState("");
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) => start(async () => {
    setError(null);
    const r = await fn();
    if (!r.ok) setError(r.error ?? "errors.generic"); else { setKg(""); router.refresh(); }
  });
  return (
    <Card data-testid="strength-forecast">
      <CardHeader title={<span className="flex items-center gap-2"><Target className="size-4 text-gold" aria-hidden />{t("compass.forecast.title")}</span>} description={t("compass.forecast.lead")} />
      <CardBody className="space-y-4">
        {items.length ? (
          <ul className="space-y-3">
            {items.map((i) => (
              <li key={i.exerciseId} className="rounded-lg border border-line p-3" data-testid="forecast-item">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium">{i.name} <span className="text-gold">→ {i.target} kg</span></p>
                    <p className={i.reached ? "text-sm font-semibold text-success" : "text-sm font-semibold"}>{i.headline}</p>
                    {i.detail && <p className="text-xs text-fg-3">{i.detail}</p>}
                  </div>
                  <Button size="sm" variant="ghost" aria-label={t("compass.forecast.remove")} disabled={pending}
                    onClick={() => run(() => removeStrengthTargetAction(i.exerciseId))}><Trash2 className="size-4" aria-hidden /></Button>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-2"><div className="h-full bg-gold" style={{ width: `${i.pct}%` }} /></div>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-fg-2">{t("compass.forecast.empty")}</p>}
        {free.length > 0 && (
          <div className="flex flex-wrap items-end gap-2">
            <label className="min-w-0 flex-1 basis-48 space-y-1 text-sm">
              <span className="text-fg-2">{t("compass.forecast.exercise")}</span>
              <Select value={ex} onChange={(e) => setEx(e.target.value)} data-testid="forecast-exercise">
                {free.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </Select>
            </label>
            <label className="w-32 space-y-1 text-sm">
              <span className="text-fg-2">{t("compass.forecast.target")}</span>
              <Input type="number" inputMode="decimal" min={1} max={1000} step={0.5} value={kg} onChange={(e) => setKg(e.target.value)} data-testid="forecast-kg" />
            </label>
            <Button size="sm" disabled={pending || !ex || !Number(kg)} data-testid="forecast-save"
              onClick={() => run(() => saveStrengthTargetAction({ exerciseId: ex, targetKg: Number(kg.replace(",", ".")) }))}>{t("compass.forecast.add")}</Button>
          </div>
        )}
        {error && <p className="text-sm text-danger" role="alert">{t(error as MessageKey)}</p>}
        <p className="text-xs text-fg-3">{t("compass.forecast.note")}</p>
      </CardBody>
    </Card>
  );
}
