"use client";

import { useState } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Card, CardBody } from "@/components/ui/card";
import { Input } from "@/components/ui/form";
import { cn } from "@/components/ui/cn";
import { mmss, racePlan } from "@/lib/compass/race";

export function RaceCalculator() {
  const { t } = useT();
  const [minutes, setMinutes] = useState(90);
  const plan = racePlan(minutes);
  const runs = plan.splits.filter((s) => s.kind === "run").reduce((a, s) => a + s.seconds, 0);
  const stations = plan.splits.filter((s) => s.kind === "station").reduce((a, s) => a + s.seconds, 0);
  return (
    <div className="space-y-4">
      <Card>
        <CardBody className="space-y-4">
          <label className="block space-y-1 text-sm">
            <span className="text-fg-2">{t("race.target")}</span>
            <div className="flex items-center gap-3">
              <input type="range" min={40} max={180} step={1} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} className="min-w-0 flex-1 accent-[var(--color-gold)]" aria-label={t("race.target")} />
              <Input type="number" min={40} max={180} value={minutes} className="w-20" data-testid="race-minutes"
                onChange={(e) => setMinutes(Math.min(180, Math.max(40, Number(e.target.value) || 40)))} />
            </div>
          </label>
          <div className="grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
            <Stat label={t("race.pace")} value={t("race.paceValue", { pace: mmss(plan.runPaceSecPerKm) })} />
            <Stat label={t("race.runs")} value={mmss(runs)} />
            <Stat label={t("race.stationsTotal")} value={mmss(stations)} />
            <Stat label={t("race.transitions")} value={mmss(plan.transitionSeconds)} />
          </div>
        </CardBody>
      </Card>
      <Card>
        <table className="w-full text-sm" data-testid="race-table">
          <thead className="text-left text-xs uppercase tracking-wide text-fg-3">
            <tr><th className="p-3">{t("race.split")}</th><th className="p-3 text-right">{t("race.time")}</th><th className="p-3 text-right">{t("race.cumulative")}</th></tr>
          </thead>
          <tbody>
            {plan.splits.map((s, i) => (
              <tr key={i} className={cn("border-t border-line", s.kind === "station" && "bg-gold/5")}>
                <td className={cn("p-3", s.kind === "station" && "font-medium text-gold")}>{s.kind === "run" ? t("race.run", { n: s.index }) : `${s.index}. ${t(`race.stations.${s.key}` as MessageKey)}`}</td>
                <td className="p-3 text-right tabular-nums">{mmss(s.seconds)}</td>
                <td className="p-3 text-right tabular-nums text-fg-2">{mmss(s.cumulative)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <p className="text-xs text-fg-3">{t("race.note")}</p>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div className="rounded-lg border border-line p-2"><p className="text-xs text-fg-3">{label}</p><p className="font-semibold tabular-nums">{value}</p></div>;
}
