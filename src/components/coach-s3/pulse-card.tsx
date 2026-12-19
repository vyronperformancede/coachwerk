"use client";

import { useState, useTransition } from "react";
import { HeartPulse } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Textarea } from "@/components/ui/form";
import { cn } from "@/components/ui/cn";
import { answerPulseAction, skipPulseAction } from "@/server/coach-s3-actions";

/** Zufriedenheits-Puls auf der Startseite: eine Frage 0–10, optionaler Kommentar. */
export function PulseCard({ id }: { id: string }) {
  const { t } = useT();
  const [score, setScore] = useState<number | null>(null);
  const [comment, setComment] = useState("");
  const [state, setState] = useState<"open" | "done" | "hidden">("open");
  const [error, setError] = useState<string | null>(null);
  const [pending, run] = useTransition();
  if (state === "hidden") return null;
  if (state === "done") return <Alert tone="success">{t("coachS3.pulse.thanks")}</Alert>;
  return (
    <section className="rounded-[var(--radius-card)] border border-gold/40 bg-gold/5 p-5" data-testid="pulse-card" aria-labelledby={`pulse-${id}`}>
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-gold"><HeartPulse className="size-4" aria-hidden />{t("coachS3.pulse.title")}</p>
      <h2 id={`pulse-${id}`} className="mt-1 text-base font-semibold">{t("coachS3.pulse.question")}</h2>
      <div className="mt-3 grid grid-cols-6 gap-1.5 sm:grid-cols-11" role="radiogroup" aria-labelledby={`pulse-${id}`}>
        {Array.from({ length: 11 }, (_, n) => (
          <button key={n} type="button" role="radio" aria-checked={score === n} onClick={() => setScore(n)} data-testid={`pulse-${n}`}
            className={cn("min-h-11 rounded-lg border text-sm font-semibold tabular-nums transition-colors",
              score === n ? "border-gold bg-gold text-bg" : "border-line bg-surface hover:border-gold")}>{n}</button>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-fg-3"><span>0 = {t("coachS3.pulse.low")}</span><span>10 = {t("coachS3.pulse.high")}</span></div>
      {score !== null && (
        <div className="mt-3 space-y-3">
          <Textarea value={comment} maxLength={500} onChange={(e) => setComment(e.target.value)} placeholder={t("coachS3.pulse.comment")} aria-label={t("coachS3.pulse.comment")} className="min-h-20" />
        </div>
      )}
      {error && <Alert tone="danger" className="mt-3">{t(error as MessageKey)}</Alert>}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button disabled={score === null} loading={pending} data-testid="pulse-send" onClick={() => run(async () => {
          const r = await answerPulseAction({ id, score, comment });
          if (r.ok) setState("done"); else setError(r.error);
        })}>{t("coachS3.pulse.send")}</Button>
        <Button variant="ghost" onClick={() => run(async () => { await skipPulseAction(id); setState("hidden"); })}>{t("coachS3.pulse.skip")}</Button>
      </div>
    </section>
  );
}
