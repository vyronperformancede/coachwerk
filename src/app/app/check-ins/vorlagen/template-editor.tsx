"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { PRESETS, QUESTION_KINDS, presetQuestion, uniqueKey, type Question, type QuestionKind } from "@/lib/checkins/questions";
import { saveCheckinTemplateAction } from "../actions";

interface Props { id: string | null; name: string; description: string; questions: Question[] }

export function TemplateEditor(props: Props) {
  const { t } = useT();
  const router = useRouter();
  const [name, setName] = useState(props.name);
  const [description, setDescription] = useState(props.description);
  const [questions, setQuestions] = useState<Question[]>(props.questions);
  const [preset, setPreset] = useState("");
  const [status, setStatus] = useState<{ ok?: boolean; error?: string }>({});
  const [pending, start] = useTransition();

  const keys = () => new Set(questions.map((q) => q.key));
  const update = (i: number, patch: Partial<Question>) => setQuestions((qs) => qs.map((q, j) => (j === i ? { ...q, ...patch } : q)));
  const updateConfig = (i: number, patch: Partial<Question["config"]>) =>
    setQuestions((qs) => qs.map((q, j) => (j === i ? { ...q, config: { ...q.config, ...patch } } : q)));
  const move = (i: number, d: -1 | 1) => setQuestions((qs) => {
    const next = [...qs];
    const [item] = next.splice(i, 1);
    next.splice(i + d, 0, item);
    return next;
  });

  const addPreset = (id: string) => {
    const p = PRESETS.find((x) => x.id === id);
    if (!p) return;
    const q = presetQuestion(p, t(`checkins.presets.${p.id}` as MessageKey), keys());
    if (p.kind === "scale") q.config = { ...q.config, minLabel: t("checkins.scaleLow"), maxLabel: t("checkins.scaleHigh") };
    setQuestions((qs) => [...qs, q]);
    setPreset("");
  };
  const addCustom = () => setQuestions((qs) => [...qs, { key: uniqueKey(`frage_${qs.length + 1}`, keys()), kind: "short_text", label: "", required: false, config: {}, metric_key: null }]);

  const changeKind = (i: number, kind: QuestionKind) => {
    const config = kind === "scale" ? { min: 1, max: 10, step: 1 } : kind === "single_choice" || kind === "multi_choice" ? { choices: [] } : {};
    update(i, { kind, config, metric_key: null });
  };

  const save = () => {
    setStatus({});
    start(async () => {
      const res = await saveCheckinTemplateAction({ id: props.id, name, description, questions });
      if (!res.ok) { setStatus({ error: res.error }); return; }
      setStatus({ ok: true });
      if (!props.id && res.id) router.replace(`/app/check-ins/vorlagen/${res.id}`);
      else router.refresh();
    });
  };

  const num = (v: string) => (v === "" ? undefined : Number(v));

  return (
    <div className="space-y-4">
      <Card className="space-y-4 p-4">
        <Field label={t("checkins.editor.name")}>{(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required />}</Field>
        <Field label={t("checkins.editor.description")} optionalLabel={t("common.optional")}>{(p) => (
          <Textarea {...p} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} rows={2} />
        )}</Field>
        <p className="text-xs text-fg-3">{t("checkins.editor.snapshotHint")}</p>
      </Card>

      <h2 className="text-lg font-semibold">{t("checkins.editor.questions")}</h2>
      {!questions.length && <p className="text-sm text-fg-3">{t("checkins.editor.noQuestions")}</p>}
      <ol className="space-y-3">
        {questions.map((q, i) => (
          <li key={q.key} data-testid={`question-${i}`}>
            <Card className="space-y-3 p-4">
              <div className="flex items-start gap-2">
                <span className="mt-3 w-6 text-sm tabular-nums text-fg-3">{i + 1}.</span>
                <div className="grid flex-1 gap-3 sm:grid-cols-[1fr_200px]">
                  <Field label={t("checkins.editor.label")}>{(p) => <Input {...p} value={q.label} onChange={(e) => update(i, { label: e.target.value })} maxLength={200} />}</Field>
                  <Field label={t("checkins.editor.kind")}>{(p) => (
                    <Select {...p} value={q.kind} onChange={(e) => changeKind(i, e.target.value as QuestionKind)}>
                      {QUESTION_KINDS.map((k) => <option key={k} value={k}>{t(`checkins.kinds.${k}`)}</option>)}
                    </Select>
                  )}</Field>
                </div>
                <div className="mt-7 flex shrink-0 gap-1">
                  <Button variant="ghost" size="sm" aria-label={t("checkins.editor.moveUp")} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="size-4" /></Button>
                  <Button variant="ghost" size="sm" aria-label={t("checkins.editor.moveDown")} disabled={i === questions.length - 1} onClick={() => move(i, 1)}><ArrowDown className="size-4" /></Button>
                  <Button variant="ghost" size="sm" aria-label={t("checkins.editor.remove")} onClick={() => setQuestions((qs) => qs.filter((_, j) => j !== i))}><Trash2 className="size-4" /></Button>
                </div>
              </div>
              <div className="space-y-3 pl-8">
                <Field label={t("checkins.editor.help")} optionalLabel={t("common.optional")}>{(p) => (
                  <Input {...p} value={q.help ?? ""} onChange={(e) => update(i, { help: e.target.value })} maxLength={500} />
                )}</Field>
                {(q.kind === "number" || q.kind === "scale") && (
                  <div className="grid gap-3 sm:grid-cols-4">
                    <Field label={t("checkins.editor.min")}>{(p) => <Input {...p} type="number" inputMode="decimal" value={q.config.min ?? ""} onChange={(e) => updateConfig(i, { min: num(e.target.value) })} />}</Field>
                    <Field label={t("checkins.editor.max")}>{(p) => <Input {...p} type="number" inputMode="decimal" value={q.config.max ?? ""} onChange={(e) => updateConfig(i, { max: num(e.target.value) })} />}</Field>
                    <Field label={t("checkins.editor.step")}>{(p) => <Input {...p} type="number" inputMode="decimal" min="0" value={q.config.step ?? ""} onChange={(e) => updateConfig(i, { step: num(e.target.value) })} />}</Field>
                    {q.kind === "number" ? (
                      <Field label={t("checkins.editor.unit")}>{(p) => <Input {...p} value={q.config.unit ?? ""} maxLength={12} onChange={(e) => updateConfig(i, { unit: e.target.value || undefined })} />}</Field>
                    ) : <div />}
                    {q.kind === "scale" && (
                      <>
                        <Field label={t("checkins.editor.minLabel")}>{(p) => <Input {...p} value={q.config.minLabel ?? ""} maxLength={40} onChange={(e) => updateConfig(i, { minLabel: e.target.value || undefined })} />}</Field>
                        <Field label={t("checkins.editor.maxLabel")}>{(p) => <Input {...p} value={q.config.maxLabel ?? ""} maxLength={40} onChange={(e) => updateConfig(i, { maxLabel: e.target.value || undefined })} />}</Field>
                      </>
                    )}
                  </div>
                )}
                {(q.kind === "single_choice" || q.kind === "multi_choice") && (
                  <Field label={t("checkins.editor.choices")}>{(p) => (
                    <Textarea {...p} rows={3} value={(q.config.choices ?? []).join("\n")}
                      onChange={(e) => updateConfig(i, { choices: e.target.value.split("\n").map((s) => s.slice(0, 80)).slice(0, 20) })}
                      onBlur={(e) => updateConfig(i, { choices: e.target.value.split("\n").map((s) => s.trim()).filter(Boolean) })} />
                  )}</Field>
                )}
                <div className="flex flex-wrap items-center gap-x-6">
                  <Checkbox label={t("checkins.editor.required")} checked={q.required} onChange={(e) => update(i, { required: e.target.checked })} />
                  {q.metric_key && <span className="text-xs text-gold">{t("checkins.editor.metric")}</span>}
                </div>
              </div>
            </Card>
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap items-end gap-2">
        <div className="w-full sm:w-72">
          <label htmlFor="preset" className="sr-only">{t("checkins.editor.addPreset")}</label>
          <Select id="preset" value={preset} onChange={(e) => addPreset(e.target.value)} data-testid="add-preset">
            <option value="">{t("checkins.editor.addPreset")} …</option>
            {PRESETS.map((p) => <option key={p.id} value={p.id}>{t(`checkins.presets.${p.id}` as MessageKey)}</option>)}
          </Select>
        </div>
        <Button variant="secondary" onClick={addCustom}><Plus className="size-4" aria-hidden />{t("checkins.editor.addCustom")}</Button>
      </div>

      <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center justify-end gap-3 border-t border-line bg-bg/95 px-4 py-3 backdrop-blur">
        {status.error && <Alert tone="danger" className="mr-auto py-2">{t(status.error as MessageKey)}</Alert>}
        {status.ok && <p role="status" className="mr-auto text-sm text-success">{t("checkins.editor.saved")}</p>}
        <Button onClick={save} loading={pending} disabled={!questions.length || !name.trim()}>{t("common.save")}</Button>
      </div>
    </div>
  );
}
