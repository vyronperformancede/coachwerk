"use client";

import { useActionState, useState, useTransition } from "react";
import { Sparkles } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { Alert, Badge } from "@/components/ui/feedback";
import { FormError } from "@/components/ui/form-message";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { initialState } from "@/lib/action-state";
import { sumDay, type PlanDraft, type PlanMode } from "@/lib/ai/plan-prompt";
import { generateAiPlanAction, grantAiPlanConsentAction, saveAiPlanAction, setOrgAiPlanAction, type PlanDraftResult } from "@/server/ai-plan-actions";

const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

/**
 * KI-Planentwurf: Vorgaben wählen → Entwurf prüfen → als unveröffentlichten Entwurf übernehmen.
 * Der Entwurf lebt nur im Browser, bis der Coach ihn übernimmt; es wird nichts automatisch zugewiesen.
 */
export function AiPlanDraftPanel({ clientId, firstName, defaultMode, allowTraining, allowNutrition, defaultDays }: {
  clientId: string; firstName: string; defaultMode: PlanMode; allowTraining: boolean; allowNutrition: boolean; defaultDays: number;
}) {
  const { t } = useT();
  const [mode, setMode] = useState<PlanMode>(defaultMode);
  const [result, setResult] = useState<PlanDraftResult | null>(null);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const modes = (["both", "training", "nutrition"] as const).filter((m) => (m === "both" ? allowTraining && allowNutrition : m === "training" ? allowTraining : allowNutrition));

  const generate = (form: FormData) => {
    setError(undefined);
    start(async () => {
      const res = await generateAiPlanAction(clientId, {
        mode, weeks: form.get("weeks"), daysPerWeek: form.get("days"), minutes: form.get("minutes"), kcal: form.get("kcal") ?? "", note: form.get("note") ?? "",
      });
      if (!res.ok) { setError(res.error); return; }
      setResult(res);
    });
  };

  return (
    <div className="space-y-6" data-testid="ai-plan">
      <Card>
        <CardHeader title={t("aiPlan.form.title")} />
        <CardBody>
          <form action={generate} className="space-y-4">
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">{t("aiPlan.form.mode")}</legend>
              <div className="flex flex-wrap gap-2">
                {modes.map((m) => (
                  <label key={m} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm ${mode === m ? "border-gold text-fg" : "border-line text-fg-2"}`}>
                    <input type="radio" name="mode" value={m} checked={mode === m} onChange={() => setMode(m)} className="accent-[var(--cw-accent)]" />
                    {t(`aiPlan.form.modes.${m}` as MessageKey)}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label={t("aiPlan.form.days")}>{(p) => (
                <Select {...p} name="days" defaultValue={String(defaultDays)}>{[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{n}</option>)}</Select>
              )}</Field>
              {mode !== "nutrition" && <Field label={t("aiPlan.form.minutes")}>{(p) => (
                <Select {...p} name="minutes" defaultValue="60">{[30, 45, 60, 75, 90].map((n) => <option key={n} value={n}>{n}</option>)}</Select>
              )}</Field>}
              {mode !== "nutrition" && <Field label={t("aiPlan.form.weeks")}>{(p) => (
                <Select {...p} name="weeks" defaultValue="4">{[1, 2, 3, 4, 5, 6, 8].map((n) => <option key={n} value={n}>{n}</option>)}</Select>
              )}</Field>}
              {mode !== "training" && <Field label={t("aiPlan.form.kcal")} hint={t("aiPlan.form.kcalHint")}>{(p) => (
                <Input {...p} name="kcal" type="number" inputMode="numeric" min={1000} max={6000} step={50} />
              )}</Field>}
            </div>
            {mode === "nutrition" && <><input type="hidden" name="minutes" value="60" /><input type="hidden" name="weeks" value="1" /></>}
            <Field label={t("aiPlan.form.note")}>{(p) => (
              <Textarea {...p} name="note" maxLength={600} rows={2} placeholder={t("aiPlan.form.notePlaceholder")} />
            )}</Field>
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" loading={pending} variant={result ? "secondary" : "primary"}>
                <Sparkles className="size-4" aria-hidden />{result ? t("aiPlan.form.regenerate") : t("aiPlan.form.generate")}
              </Button>
              {pending && <span className="text-sm text-fg-3" role="status">{t("aiPlan.form.generating")}</span>}
            </div>
            {error && <Alert tone="warning">{t(error as MessageKey)}</Alert>}
          </form>
        </CardBody>
      </Card>
      {result && !pending && <DraftReview key={JSON.stringify(result.draft).length + result.draft.summary} clientId={clientId} firstName={firstName} result={result} />}
    </div>
  );
}

function DraftReview({ clientId, firstName, result }: { clientId: string; firstName: string; result: PlanDraftResult }) {
  const { t } = useT();
  const { draft } = result;
  const [useTraining, setUseTraining] = useState(Boolean(draft.training));
  const [useNutrition, setUseNutrition] = useState(Boolean(draft.nutrition));
  const [trainingName, setTrainingName] = useState(draft.training?.name ?? "");
  const [nutritionName, setNutritionName] = useState(draft.nutrition?.name ?? "");
  const [saved, setSaved] = useState<{ trainingId: string | null; nutritionId: string | null } | null>(null);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const dropped = result.dropped.exercises + result.dropped.foods;

  const save = () => {
    setError(undefined);
    start(async () => {
      const res = await saveAiPlanAction(clientId, {
        draft, training: useTraining, nutrition: useNutrition,
        trainingName: trainingName.trim() || undefined, nutritionName: nutritionName.trim() || undefined,
      });
      if (!res.ok) { setError(res.error); return; }
      setSaved({ trainingId: res.trainingId, nutritionId: res.nutritionId });
    });
  };

  return (
    <div className="space-y-6" data-testid="ai-plan-draft">
      <Card>
        <CardHeader title={t("aiPlan.draft.title")} />
        <CardBody className="space-y-4">
          {draft.medical_flag && <Alert tone="warning">{t("aiPlan.draft.medicalFlag")}</Alert>}
          {result.restrictionsWithheld && <Alert tone="warning">{t("aiPlan.source.restrictionsWithheld")}</Alert>}
          <section>
            <h3 className="mb-1 text-sm font-semibold">{t("aiPlan.draft.summary")}</h3>
            <p className="whitespace-pre-wrap text-sm text-fg-2">{draft.summary}</p>
          </section>
          {draft.considerations.length > 0 && (
            <section>
              <h3 className="mb-1 text-sm font-semibold">{t("aiPlan.draft.considerations")}</h3>
              <ul className="list-disc space-y-1 pl-5 text-sm text-fg-2">{draft.considerations.map((c, i) => <li key={i}>{c}</li>)}</ul>
            </section>
          )}
          {dropped > 0 && <p className="text-xs text-fg-3">{t("aiPlan.draft.dropped", { count: dropped })}</p>}
        </CardBody>
      </Card>

      {draft.training && <TrainingPreview training={draft.training} exercises={result.exercises} />}
      {draft.nutrition && <NutritionPreview nutrition={draft.nutrition} foods={result.foods} />}

      <Card>
        <CardHeader title={t("aiPlan.draft.adopt")} />
        <CardBody className="space-y-4">
          {saved ? (
            <div className="space-y-3" data-testid="ai-plan-saved">
              <Alert tone="success">{t("aiPlan.draft.saved", { name: firstName })}</Alert>
              <div className="flex flex-wrap gap-2">
                {saved.trainingId && <ButtonLink href={`/app/training/${saved.trainingId}`}>{t("aiPlan.draft.openTraining")}</ButtonLink>}
                {saved.nutritionId && <ButtonLink href={`/app/ernaehrung/${saved.nutritionId}`} variant={saved.trainingId ? "secondary" : "primary"}>{t("aiPlan.draft.openNutrition")}</ButtonLink>}
              </div>
            </div>
          ) : (
            <>
              {draft.training && (
                <div className="space-y-2">
                  <Checkbox label={t("aiPlan.draft.adoptTraining")} checked={useTraining} onChange={(e) => setUseTraining(e.target.checked)} />
                  {useTraining && <Field label={t("aiPlan.draft.planName")}>{(p) => <Input {...p} value={trainingName} maxLength={120} onChange={(e) => setTrainingName(e.target.value)} />}</Field>}
                </div>
              )}
              {draft.nutrition && (
                <div className="space-y-2">
                  <Checkbox label={t("aiPlan.draft.adoptNutrition")} checked={useNutrition} onChange={(e) => setUseNutrition(e.target.checked)} />
                  {useNutrition && <Field label={t("aiPlan.draft.planName")}>{(p) => <Input {...p} value={nutritionName} maxLength={120} onChange={(e) => setNutritionName(e.target.value)} />}</Field>}
                </div>
              )}
              {error && <Alert tone="warning">{t(error as MessageKey)}</Alert>}
              <Button type="button" data-testid="ai-plan-save" onClick={save} loading={pending} disabled={!useTraining && !useNutrition}>{pending ? t("aiPlan.draft.saving") : t("aiPlan.draft.save")}</Button>
            </>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

function TrainingPreview({ training, exercises }: { training: NonNullable<PlanDraft["training"]>; exercises: Record<string, string> }) {
  const { t } = useT();
  const first = training.weeks[0];
  return (
    <Card data-testid="ai-plan-training">
      <CardHeader title={`${t("aiPlan.draft.training")}: ${training.name}`} description={training.goal ?? undefined} />
      <CardBody className="space-y-4">
        {training.description && <p className="text-sm text-fg-2">{training.description}</p>}
        {training.weeks.length > 1 && (
          <section>
            <h3 className="mb-1 text-sm font-semibold">{t("aiPlan.draft.progression")}</h3>
            <p className="mb-2 text-xs text-fg-3">{t("aiPlan.draft.weekHint")}</p>
            <ul className="flex flex-wrap gap-2 text-xs">
              {training.weeks.map((w, i) => {
                const sd = (w.days[0]?.exercises[0]?.sets ?? 0) - (first.days[0]?.exercises[0]?.sets ?? 0);
                const rd = (w.days[0]?.exercises[0]?.rir ?? 0) - (first.days[0]?.exercises[0]?.rir ?? 0);
                return (
                  <li key={i} className="rounded-lg border border-line px-2 py-1">
                    <span className="font-medium">{w.label || t("aiPlan.draft.week", { n: i + 1 })}</span>
                    {w.is_deload && <Badge tone="warning" className="ml-1">{t("aiPlan.draft.deload")}</Badge>}
                    <span className="ml-1 text-fg-3">{i === 0 || (sd === 0 && rd === 0) ? t("aiPlan.draft.noChange") : [sd ? t("aiPlan.draft.setsDelta", { delta: signed(sd) }) : null, rd ? t("aiPlan.draft.rirDelta", { delta: signed(rd) }) : null].filter(Boolean).join(", ")}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        <div className="grid gap-4 md:grid-cols-2">
          {first.days.map((d) => (
            <section key={d.day_index} className="min-w-0 rounded-lg border border-line p-3">
              <h3 className="text-sm font-semibold">{t(`training.weekdaysShort.${d.day_index}` as MessageKey)} · {d.name}</h3>
              {d.notes && <p className="mt-1 text-xs text-fg-3">{d.notes}</p>}
              <ol className="mt-2 space-y-2 text-sm">
                {d.exercises.map((e, i) => (
                  <li key={i} className="min-w-0">
                    <div className="font-medium break-words">{exercises[e.slug] ?? e.slug}</div>
                    <div className="text-xs text-fg-2">
                      {[t("aiPlan.draft.sets", { sets: e.sets }) + " " + (e.seconds != null ? t("aiPlan.draft.seconds", { n: e.seconds })
                        : e.reps_min != null && e.reps_max != null && e.reps_max !== e.reps_min ? t("aiPlan.draft.reps", { min: e.reps_min, max: e.reps_max }) : t("aiPlan.draft.repsSingle", { n: e.reps_min ?? e.reps_max ?? 0 })),
                        e.rir != null ? t("aiPlan.draft.rir", { n: e.rir }) : null,
                        e.rest_seconds != null ? t("aiPlan.draft.rest", { n: e.rest_seconds }) : null].filter(Boolean).join(" · ")}
                    </div>
                    {e.notes && <div className="text-xs text-fg-3">{e.notes}</div>}
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      </CardBody>
    </Card>
  );
}

function NutritionPreview({ nutrition, foods }: { nutrition: NonNullable<PlanDraft["nutrition"]>; foods: PlanDraftResult["foods"] }) {
  const { t } = useT();
  const per100 = new Map(Object.entries(foods));
  return (
    <Card data-testid="ai-plan-nutrition">
      <CardHeader title={`${t("aiPlan.draft.nutrition")}: ${nutrition.name}`} description={nutrition.description ?? undefined} />
      <CardBody className="space-y-4">
        <p className="text-xs text-fg-3">{t("aiPlan.draft.estimate")}</p>
        {nutrition.days.map((d, di) => {
          const sum = sumDay(d, per100);
          return (
            <section key={di} className="space-y-3 rounded-lg border border-line p-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold">{d.name} <span className="font-normal text-fg-3">({t(`nutrition.dayKinds.${d.kind}` as MessageKey)} · {d.weekdays.map((w) => t(`training.weekdaysShort.${w}` as MessageKey)).join(", ")})</span></h3>
              </div>
              <dl className="grid gap-2 text-xs sm:grid-cols-2">
                <div><dt className="text-fg-3">{t("aiPlan.draft.target")}</dt><dd className="tabular-nums">{t("aiPlan.draft.kcal", { n: d.kcal })} · {t("aiPlan.draft.macros", { p: d.protein_g, c: d.carbs_g, f: d.fat_g })}</dd></div>
                <div><dt className="text-fg-3">{t("aiPlan.draft.actual")}</dt><dd className="tabular-nums">{t("aiPlan.draft.kcal", { n: Math.round(sum.kcal) })} · {t("aiPlan.draft.macros", { p: Math.round(sum.protein), c: Math.round(sum.carbs), f: Math.round(sum.fat) })}</dd></div>
              </dl>
              {d.notes && <p className="text-xs text-fg-3">{d.notes}</p>}
              <div className="grid gap-3 md:grid-cols-2">
                {d.meals.map((m, mi) => (
                  <div key={mi} className="min-w-0">
                    <div className="text-sm font-medium">{m.time ? `${m.time} · ` : ""}{m.name}</div>
                    <ul className="text-xs text-fg-2">
                      {m.items.map((it, ii) => <li key={ii} className="break-words">{it.amount} {foods[it.code]?.unit ?? "g"} {foods[it.code]?.name ?? it.code}</li>)}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </CardBody>
    </Card>
  );
}

/** Aktivierung durch Inhaber/Admin (Bestätigung der Datenschutzhinweise). */
export function AiPlanActivateForm({ enabled, clientId }: { enabled: boolean; clientId?: string }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(setOrgAiPlanAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="space-y-3" data-testid="ai-plan-activate">
      <FormError error={state.error} />
      <input type="hidden" name="enabled" value={enabled ? "0" : "1"} />
      {clientId && <input type="hidden" name="clientId" value={clientId} />}
      {!enabled && <Checkbox name="accept" label={t("ai.settings.accept")} required />}
      <Button type="submit" variant={enabled ? "secondary" : "primary"} loading={pending}>{enabled ? t("aiPlan.activate.disable") : t("aiPlan.activate.enable")}</Button>
    </form>
  );
}

/** Einwilligung des Kunden. Widerruf über die Einwilligungsliste. */
export function AiPlanConsentForm() {
  const { t } = useT();
  const [state, action, pending] = useActionState(grantAiPlanConsentAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="space-y-3" data-testid="ai-plan-consent-form">
      <FormError error={state.error} />
      <Checkbox name="accept" label={t("aiPlan.consent.accept")} required />
      <Button type="submit" loading={pending}>{t("aiPlan.consent.grant")}</Button>
    </form>
  );
}
