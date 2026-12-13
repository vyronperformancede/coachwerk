"use client";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Field, Select, Textarea } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import type { SurveyQuestion } from "@/lib/surveys";
import { answerSurveyAction } from "./actions";

function Scale({ name, min, max, required, labels }: { name: string; min: number; max: number; required: boolean; labels: [string, string] }) {
  return (
    <div>
      <div className="flex flex-wrap gap-1.5" role="radiogroup">
        {Array.from({ length: max - min + 1 }, (_, i) => min + i).map((n) => (
          <label key={n} className="cursor-pointer">
            <input type="radio" name={name} value={n} required={required} className="peer sr-only" />
            <span className="flex size-11 items-center justify-center rounded-lg border border-line text-sm tabular-nums peer-checked:border-gold peer-checked:bg-gold/15 peer-checked:text-fg peer-focus-visible:ring-2 peer-focus-visible:ring-gold hover:border-fg-3">{n}</span>
          </label>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-fg-3"><span>{labels[0]}</span><span>{labels[1]}</span></div>
    </div>
  );
}

export function AnswerSurveyForm({ id, questions }: { id: string; questions: SurveyQuestion[] }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(answerSurveyAction, initialState);
  const keep = useKeepForm(action, state);
  const err = (k: string) => (state.fieldErrors?.[k] ? t(state.fieldErrors[k] as MessageKey) : undefined);
  return (
    <form {...keep} className="space-y-5">
      <input type="hidden" name="id" value={id} />
      <FormError error={state.error} />
      {questions.map((q) => (
        q.kind === "rating" || q.kind === "nps" ? (
          <fieldset key={q.key}>
            <legend className="mb-2 text-sm font-medium">{q.label}{!q.required && <span className="ml-1 font-normal text-fg-3">({t("common.optional")})</span>}</legend>
            <Scale name={q.key} min={q.kind === "rating" ? 1 : 0} max={q.kind === "rating" ? 5 : 10} required={q.required}
              labels={q.kind === "rating" ? [t("feedback.low"), t("feedback.high")] : [t("feedback.unlikely"), t("feedback.likely")]} />
            {err(q.key) && <p role="alert" className="mt-1 text-xs text-danger">{err(q.key)}</p>}
          </fieldset>
        ) : q.kind === "choice" ? (
          <Field key={q.key} label={q.label} optionalLabel={q.required ? undefined : t("common.optional")} error={err(q.key)}>{(p) => (
            <Select {...p} name={q.key} required={q.required} defaultValue="">
              <option value="">{t("feedback.choose")}</option>
              {q.choices?.map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
          )}</Field>
        ) : (
          <Field key={q.key} label={q.label} optionalLabel={q.required ? undefined : t("common.optional")} error={err(q.key)}>
            {(p) => <Textarea {...p} name={q.key} required={q.required} maxLength={2000} />}
          </Field>
        )
      ))}
      <Button type="submit" loading={pending}>{t("feedback.submit")}</Button>
    </form>
  );
}
