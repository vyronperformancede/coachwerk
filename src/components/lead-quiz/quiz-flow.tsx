"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, RotateCcw } from "lucide-react";
import { useT } from "@/i18n/client";
import { initialState } from "@/lib/action-state";
import { buildQuizPreview, QUIZ_KEYS, QUIZ_QUESTIONS, type QuizAnswers, type QuizKey } from "@/lib/lead-quiz";
import { submitLeadQuizAction } from "@/app/coach/[slug]/quiz/actions";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { QuizPreviewView } from "./quiz-preview";

/**
 * Ablauf des Lead-Quiz: Start → 6 Fragen (Antwort tippen = weiter) → Plan-Vorschau sofort im Browser →
 * optional Antworten mit Einwilligung an den Coach senden. Vor dem Absenden verlässt nichts den Browser.
 */
export function QuizFlow({ slug, coach, headline, intro, draft }: { slug: string; coach: string; headline: string; intro: string; draft?: boolean }) {
  const { t, locale } = useT();
  const [step, setStep] = useState(-1); // -1 Start, 0–5 Fragen, 6 Ergebnis
  const [answers, setAnswers] = useState<Partial<QuizAnswers>>({});
  const [state, formAction, pending] = useActionState(submitLeadQuizAction, initialState);
  const form = useKeepForm(formAction, state, { resetOnSuccess: false });
  const heading = useRef<HTMLHeadingElement>(null);
  const total = QUIZ_KEYS.length;
  const done = step >= total;
  const preview = useMemo(() => (done ? buildQuizPreview(answers as QuizAnswers) : null), [done, answers]);

  // Fokus nach jedem Schritt auf die neue Überschrift (Tastatur und Screenreader)
  useEffect(() => { if (step >= 0) heading.current?.focus(); }, [step]);

  const choose = (key: QuizKey, value: string) => {
    setAnswers((a) => ({ ...a, [key]: value }));
    setStep((s) => s + 1);
  };
  const restart = () => { setAnswers({}); setStep(0); };

  if (step === -1) {
    return (
      <div className="mx-auto max-w-2xl space-y-6 text-center">
        <h1 className="text-3xl font-semibold text-fg">{headline}</h1>
        <p className="text-fg-2">{intro}</p>
        <Button type="button" onClick={() => setStep(0)} data-testid="quiz-start">{t("leadQuiz.start")}</Button>
        <p className="text-xs text-fg-3">{t("leadQuiz.contact.privacyNote")}</p>
      </div>
    );
  }

  if (!done) {
    const key = QUIZ_KEYS[step];
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="space-y-2">
          <p className="text-sm text-fg-3">{t("leadQuiz.step", { n: step + 1, total })}</p>
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={step}>
            <div className="h-full bg-gold transition-all" style={{ width: `${(step / total) * 100}%` }} />
          </div>
        </div>
        <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold text-fg outline-none">{t(`leadQuiz.questions.${key}`)}</h1>
        <ul className="grid gap-3 sm:grid-cols-2">
          {(QUIZ_QUESTIONS[key] as readonly string[]).map((v) => (
            <li key={v}>
              <button type="button" onClick={() => choose(key, v)} data-testid={`quiz-${key}-${v}`}
                aria-pressed={answers[key] === v}
                className={`min-h-14 w-full rounded-[var(--radius-card)] border px-4 py-3 text-left text-sm transition-colors hover:border-gold focus-visible:border-gold focus-visible:outline-none ${answers[key] === v ? "border-gold bg-gold/10 text-fg" : "border-line bg-surface text-fg"}`}>
                {t(`leadQuiz.options.${key}.${v}` as Parameters<typeof t>[0])}
              </button>
            </li>
          ))}
        </ul>
        {step > 0 && (
          <button type="button" onClick={() => setStep((s) => s - 1)} className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-2 hover:text-fg">
            <ArrowLeft className="size-4" aria-hidden />{t("leadQuiz.back")}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <div className="space-y-2">
          <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold text-fg outline-none sm:text-3xl">{t("leadQuiz.result.title")}</h1>
          <p className="text-fg-2">{t("leadQuiz.result.intro", { coach })}</p>
        </div>
        {preview && <QuizPreviewView preview={preview} t={t} locale={locale} />}
        <p className="text-xs text-fg-3">{t("leadQuiz.result.disclaimer")}</p>
        <button type="button" onClick={restart} className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-2 hover:text-fg">
          <RotateCcw className="size-4" aria-hidden />{t("leadQuiz.restart")}
        </button>
      </section>

      <Card id="anfrage">
        <CardHeader title={t("leadQuiz.contact.title", { coach })} description={t("leadQuiz.contact.text", { coach })} />
        <CardBody>
          {state.ok ? (
            <p role="status" className="flex items-start gap-2 text-sm text-success" data-testid="quiz-sent">
              <CheckCircle2 className="mt-0.5 size-5 shrink-0" aria-hidden />{t("leadQuiz.contact.sent", { coach })}
            </p>
          ) : draft ? <p className="text-sm text-fg-3">{t("coachSite.contactDraft")}</p> : (
            <form {...form} className="space-y-3">
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="answers" value={JSON.stringify(answers)} />
              <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
                <label>Website<input type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" /></label>
              </div>
              <FormError error={state.error} />
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t("coachSite.firstName")}>{(p) => <Input {...p} name="firstName" required maxLength={80} autoComplete="given-name" />}</Field>
                <Field label={t("coachSite.lastName")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="lastName" maxLength={80} autoComplete="family-name" />}</Field>
                <Field label={t("coachSite.email")}>{(p) => <Input {...p} name="email" type="email" required maxLength={200} autoComplete="email" />}</Field>
                <Field label={t("coachSite.phone")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="phone" type="tel" maxLength={40} autoComplete="tel" />}</Field>
              </div>
              <Field label={t("leadQuiz.contact.message")} optionalLabel={t("common.optional")} hint={t("leadQuiz.contact.healthNote")}>
                {(p) => <Textarea {...p} name="message" maxLength={1000} rows={3} />}
              </Field>
              <Checkbox name="consent" required label={<>{t("leadQuiz.contact.consent", { coach })} <Link href={`/coach/${slug}/datenschutz`} className="text-gold underline">{t("leads.public.privacyLink")}</Link></>} />
              <Button type="submit" loading={pending} data-testid="quiz-submit">{t("leadQuiz.contact.submit")}</Button>
            </form>
          )}
        </CardBody>
      </Card>
      <p className="text-center"><Link href={`/coach/${slug}`} className={buttonClasses("ghost", "sm")}>{t("coachSite.back")}</Link></p>
    </div>
  );
}
