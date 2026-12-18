"use client";

import { useState, useTransition } from "react";
import { BatteryCharging } from "lucide-react";
import { useT } from "@/i18n/client";
import { formatDate } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { acceptDeloadAction, dismissDeloadAction, endDeloadAction } from "@/server/s-training-actions";
import type { DeloadReason } from "@/lib/workout/deload";

type State = { kind: "active"; id: string; endDate: string } | { kind: "suggest"; reasons: DeloadReason[]; streak: number };

/** Deload-Vorschlag bzw. laufende Entlastungswoche auf der Trainingsseite. */
export function DeloadCard({ state, pct }: { state: State; pct: number }) {
  const { t, locale } = useT();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) => start(async () => {
    const r = await fn();
    setError(r.ok ? null : (r.error ?? "errors.generic"));
  });
  const title = <span className="flex items-center gap-2"><BatteryCharging className="size-4 text-gold" aria-hidden />{t(state.kind === "active" ? "sTraining.deload.activeTitle" : "sTraining.deload.title")}</span>;
  return (
    <Card data-testid={state.kind === "active" ? "deload-active" : "deload-suggest"}>
      <CardHeader title={title} />
      <CardBody className="space-y-3">
        {state.kind === "active" ? (
          <>
            <p className="text-sm text-fg-2">{t("sTraining.deload.activeText", { date: formatDate(state.endDate, locale), pct })}</p>
            <Button type="button" size="sm" variant="secondary" disabled={pending} onClick={() => run(() => endDeloadAction(state.id))}>{t("sTraining.deload.end")}</Button>
          </>
        ) : (
          <>
            <p className="text-sm text-fg-2">{t("sTraining.deload.lead", { weeks: state.streak })}</p>
            <div className="text-sm">
              <p className="text-fg-3">{t("sTraining.deload.why")}</p>
              <ul className="ml-4 list-disc text-fg-2">
                {state.reasons.map((r) => <li key={r}>{t(`sTraining.deload.reasons.${r}` as MessageKey)}</li>)}
              </ul>
            </div>
            <p className="text-sm font-medium">{t("sTraining.deload.plan", { pct })}</p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" disabled={pending} onClick={() => run(acceptDeloadAction)} data-testid="deload-accept">{t("sTraining.deload.accept")}</Button>
              <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => run(dismissDeloadAction)}>{t("sTraining.deload.dismiss")}</Button>
            </div>
          </>
        )}
        {error && <p className="text-sm text-danger">{t(error as MessageKey)}</p>}
      </CardBody>
    </Card>
  );
}
