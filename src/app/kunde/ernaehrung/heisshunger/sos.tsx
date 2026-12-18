"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Droplets, Footprints, HelpCircle, Wind } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { CRAVING_KINDS, type CravingKind } from "@/lib/nutrition/tools";
import { saveCravingAction } from "../werkzeuge/actions";

const SOS_SECONDS = 300;
const STEPS = [
  { key: "water", icon: Droplets },
  { key: "breathe", icon: Wind },
  { key: "move", icon: Footprints },
  { key: "check", icon: HelpCircle },
] as const;
type Outcome = "passed" | "swapped" | "ate";

function Scale({ value, onChange, label, testid }: { value: number; onChange: (v: number) => void; label: string; testid: string }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">{label}</legend>
      <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10" data-testid={testid}>
        {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
          <button key={n} type="button" aria-pressed={value === n} onClick={() => onChange(n)}
            className={cn("h-11 rounded-lg border text-sm font-semibold tabular-nums transition", value === n ? "border-gold bg-gold text-on-gold" : "border-line hover:border-gold/60")}>{n}</button>
        ))}
      </div>
    </fieldset>
  );
}

export function SosFlow() {
  const { t } = useT();
  const router = useRouter();
  const [phase, setPhase] = useState<"start" | "wave" | "after" | "done">("start");
  const [kind, setKind] = useState<CravingKind>("sweet");
  const [intensity, setIntensity] = useState(7);
  const [after, setAfter] = useState(4);
  const [outcome, setOutcome] = useState<Outcome>("passed");
  const [left, setLeft] = useState(SOS_SECONDS);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (phase !== "wave") return;
    const end = Date.now() + left * 1000;
    const id = setInterval(() => {
      const s = Math.max(0, Math.round((end - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) { clearInterval(id); setPhase("after"); }
    }, 500);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Startwert nur beim Wechsel in die Welle
  }, [phase]);

  const save = () => start(async () => {
    setError(null);
    const r = await saveCravingAction({ kind, intensity, afterIntensity: after, outcome });
    if (!r.ok) { setError(r.error); return; }
    setPhase("done");
    router.refresh();
  });

  const activeStep = Math.min(STEPS.length - 1, Math.floor(((SOS_SECONDS - left) / SOS_SECONDS) * STEPS.length));
  const mmss = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;

  return (
    <Card data-testid="sos-flow">
      <CardBody className="space-y-4">
        {phase === "start" && (
          <>
            <fieldset>
              <legend className="mb-2 text-sm font-medium">{t("nutriTools.sos.kind")}</legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {CRAVING_KINDS.map((k) => (
                  <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} data-testid={`sos-kind-${k}`}
                    className={cn("min-h-11 rounded-lg border px-3 text-sm transition", kind === k ? "border-gold bg-gold/15 font-semibold" : "border-line hover:border-gold/60")}>
                    {t(`nutriTools.sos.kinds.${k}` as MessageKey)}
                  </button>
                ))}
              </div>
            </fieldset>
            <Scale value={intensity} onChange={setIntensity} label={t("nutriTools.sos.intensity")} testid="sos-intensity" />
            <Button size="lg" className="w-full" data-testid="sos-start" onClick={() => { setLeft(SOS_SECONDS); setPhase("wave"); }}>{t("nutriTools.sos.start")}</Button>
          </>
        )}
        {phase === "wave" && (
          <>
            <p className="text-center text-4xl font-semibold tabular-nums text-gold" role="timer" aria-live="off">{mmss}</p>
            <p className="sr-only" aria-live="polite">{t("nutriTools.sos.timer", { time: mmss })}</p>
            <ol className="space-y-2">
              {STEPS.map((s, i) => (
                <li key={s.key} className={cn("flex items-start gap-3 rounded-lg border p-3 text-sm transition", i === activeStep ? "border-gold bg-gold/10" : i < activeStep ? "border-line text-fg-3" : "border-line")}>
                  <s.icon className={cn("mt-0.5 size-5 shrink-0", i === activeStep ? "text-gold" : "text-fg-3")} aria-hidden />
                  <span>{t(`nutriTools.sos.steps.${s.key}` as MessageKey)}</span>
                </li>
              ))}
            </ol>
            <Button variant="ghost" className="w-full" onClick={() => setPhase("after")} data-testid="sos-skip">{t("nutriTools.sos.skip")}</Button>
          </>
        )}
        {phase === "after" && (
          <>
            <Scale value={after} onChange={setAfter} label={t("nutriTools.sos.after")} testid="sos-after" />
            <fieldset>
              <legend className="mb-2 text-sm font-medium">{t("nutriTools.sos.outcome")}</legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {(["passed", "swapped", "ate"] as const).map((o) => (
                  <button key={o} type="button" aria-pressed={outcome === o} onClick={() => setOutcome(o)} data-testid={`sos-outcome-${o}`}
                    className={cn("min-h-11 rounded-lg border px-3 text-sm transition", outcome === o ? "border-gold bg-gold/15 font-semibold" : "border-line hover:border-gold/60")}>
                    {t(`nutriTools.sos.outcomes.${o}` as MessageKey)}
                  </button>
                ))}
              </div>
            </fieldset>
            <Button className="w-full" loading={pending} onClick={save} data-testid="sos-save">{t("nutriTools.sos.save")}</Button>
          </>
        )}
        {phase === "done" && (
          <>
            <p className="text-sm text-success" role="status">{t("nutriTools.sos.saved")}</p>
            <Button variant="secondary" onClick={() => { setPhase("start"); setLeft(SOS_SECONDS); }}>{t("nutriTools.sos.start")}</Button>
          </>
        )}
        {error && <p className="text-sm text-danger" role="alert">{t(error as MessageKey)}</p>}
      </CardBody>
    </Card>
  );
}
