"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { MATCH_BUDGETS, MATCH_FORMATS, MATCH_GOALS, MATCH_LANGS, rankCoaches, type MatchAnswers, type MatchListing } from "@/lib/together/coach-match";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Badge, EmptyState } from "@/components/ui/feedback";
import { Input } from "@/components/ui/form";
import { cn } from "@/components/ui/cn";

export interface QuizCoach extends MatchListing { photoUrl: string | null }

type Step = "goal" | "format" | "language" | "budget" | "city";
const budgetKey = (b: number) => (b === 0 ? "any" : `b${b}`);

function Choice({ selected, onClick, children, testId }: { selected: boolean; onClick: () => void; children: React.ReactNode; testId: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={selected} data-testid={testId}
      className={cn("flex min-h-12 w-full items-center justify-between gap-2 rounded-lg border px-4 py-3 text-left text-sm transition",
        selected ? "border-gold bg-gold/10 text-fg" : "border-line text-fg-2 hover:border-gold/50")}>
      <span>{children}</span>{selected && <Check className="size-4 text-gold" aria-hidden />}
    </button>
  );
}

export function CoachQuiz({ coaches }: { coaches: QuizCoach[] }) {
  const { t } = useT();
  const [a, setA] = useState<Partial<MatchAnswers>>({});
  const [i, setI] = useState(0);
  const [done, setDone] = useState(false);
  const steps: Step[] = a.format === "in_person" ? ["goal", "format", "language", "budget", "city"] : ["goal", "format", "language", "budget"];
  const step = steps[Math.min(i, steps.length - 1)];
  const ready = a.goal && a.format && a.language && a.budget !== undefined;
  const results = useMemo(() => (done && ready ? rankCoaches(coaches, a as MatchAnswers).slice(0, 5) : []), [done, ready, coaches, a]);
  const byId = new Map(coaches.map((c) => [c.organizationId, c]));

  if (done) {
    const good = results.filter((r) => r.score >= 40);
    return (
      <div className="space-y-3" data-testid="quiz-results">
        <h2 className="text-lg font-semibold">{t("together.quiz.resultTitle")}</h2>
        {good.length === 0 && <EmptyState title={t("together.quiz.none")} />}
        {good.map((r) => {
          const c = byId.get(r.listing.organizationId)!;
          return (
            <Card key={c.organizationId}>
              <CardBody className="space-y-3" data-testid="quiz-result">
                <div className="flex items-start gap-3">
                  {c.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- öffentliche Storage-URL, bereits als WebP optimiert
                    <img src={c.photoUrl} alt="" className="size-14 shrink-0 rounded-full object-cover" />
                  ) : <div className="size-14 shrink-0 rounded-full bg-bg-2" aria-hidden />}
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{c.name}</p>
                    {c.headline && <p className="text-sm text-fg-2">{c.headline}</p>}
                    {c.priceFrom != null && <p className="text-xs text-fg-3">{t("together.quiz.priceFrom", { price: c.priceFrom })}</p>}
                  </div>
                  <span className="shrink-0 rounded-full border border-gold/50 px-3 py-1 text-sm font-semibold text-gold">{t("together.quiz.match", { n: r.score })}</span>
                </div>
                {r.reasons.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {r.reasons.map((x) => <Badge key={x} tone="success">{t(`together.quiz.reasons.${x}` as MessageKey)}</Badge>)}
                  </div>
                )}
                <Link href={`/kunde/coach-finden/${c.organizationId}`} className={buttonClasses("secondary", "sm")}>{t("together.quiz.details")}</Link>
              </CardBody>
            </Card>
          );
        })}
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" onClick={() => { setDone(false); setI(0); setA({}); }}>{t("together.quiz.restart")}</Button>
          <Link href="/kunde/coach-finden" className={buttonClasses("secondary")}>{t("together.quiz.all")}</Link>
        </div>
      </div>
    );
  }

  const options: { key: string; label: string; selected: boolean; pick: () => void }[] =
    step === "goal" ? MATCH_GOALS.map((g) => ({ key: g, label: t(`together.quiz.goals.${g}` as MessageKey), selected: a.goal === g, pick: () => setA({ ...a, goal: g }) }))
    : step === "format" ? MATCH_FORMATS.map((f) => ({ key: f, label: t(`together.quiz.formats.${f}` as MessageKey), selected: a.format === f, pick: () => setA({ ...a, format: f }) }))
    : step === "language" ? MATCH_LANGS.map((l) => ({ key: l, label: t(`together.quiz.langs.${l}` as MessageKey), selected: a.language === l, pick: () => setA({ ...a, language: l }) }))
    : step === "budget" ? MATCH_BUDGETS.map((b) => ({ key: String(b), label: t(`together.quiz.budgets.${budgetKey(b)}` as MessageKey), selected: a.budget === b, pick: () => setA({ ...a, budget: b }) }))
    : [];
  const answered = step === "city" || options.some((o) => o.selected);
  const last = i >= steps.length - 1;
  return (
    <Card>
      <CardBody className="space-y-4" data-testid="coach-quiz">
        <div className="space-y-2">
          <p className="text-xs text-fg-3">{t("together.quiz.step", { n: i + 1, total: steps.length })}</p>
          <div className="h-1.5 overflow-hidden rounded-full bg-bg-2"><div className="h-full bg-gold transition-all" style={{ width: `${((i + 1) / steps.length) * 100}%` }} /></div>
          <h2 className="text-lg font-semibold">{t(`together.quiz.q.${step}` as MessageKey)}</h2>
        </div>
        {step === "city" ? (
          <div className="space-y-1">
            <Input value={a.city ?? ""} maxLength={60} placeholder={t("together.quiz.cityPlaceholder")} onChange={(e) => setA({ ...a, city: e.target.value })} aria-label={t("together.quiz.q.city")} />
            <p className="text-xs text-fg-3">{t("together.quiz.cityHint")}</p>
          </div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {options.map((o) => <Choice key={o.key} testId={`quiz-opt-${o.key}`} selected={o.selected} onClick={o.pick}>{o.label}</Choice>)}
          </div>
        )}
        <div className="flex justify-between gap-2">
          <Button variant="ghost" disabled={i === 0} onClick={() => setI(i - 1)}>{t("together.quiz.back")}</Button>
          <Button disabled={!answered} onClick={() => (last ? setDone(true) : setI(i + 1))} data-testid="quiz-next">{last ? t("together.quiz.show") : t("together.quiz.next")}</Button>
        </div>
      </CardBody>
    </Card>
  );
}
