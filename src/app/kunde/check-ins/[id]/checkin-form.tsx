"use client";

import { useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BarChart3, Camera, Paperclip, X } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { Checkbox, Input, Textarea } from "@/components/ui/form";
import { cn } from "@/components/ui/cn";
import { deleteFile, uploadFile } from "@/lib/files/upload-client";
import { missingRequired, type AnswerValue, type Answers, type CheckinStatus, type Question } from "@/lib/checkins/questions";
import type { AttachmentRef } from "@/components/checkins/answers";
import { saveCheckinAction } from "../actions";
import { AiFilledBadge, VoiceCheckinPanel, type VoiceApplied, type VoiceOffer } from "@/components/checkins/voice-checkin";

interface Props {
  id: string;
  status: CheckinStatus;
  questions: Question[];
  initialAnswers: Answers;
  initialAttachments: AttachmentRef[];
  initialNote: string;
  initialCall: boolean;
  /** Check-in per Sprache (null = nicht angeboten) */
  voice?: VoiceOffer;
  /** Fragen, die zuletzt per Sprache vorausgefüllt wurden */
  initialAiKeys?: string[];
  /** N14: eigene Wochenbilanz (fertige Zeilen) vor dem Abschicken */
  weekLines?: string[];
}

export function CheckinForm(props: Props) {
  const { t } = useT();
  const router = useRouter();
  const [answers, setAnswers] = useState<Answers>(props.initialAnswers);
  const [mimes, setMimes] = useState<Record<string, string>>(() => Object.fromEntries(props.initialAttachments.map((a) => [a.file_id, a.mime])));
  const [note, setNote] = useState(props.initialNote);
  const [call, setCall] = useState(props.initialCall);
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const [uploading, setUploading] = useState(0);
  const [aiKeys, setAiKeys] = useState<Set<string>>(() => new Set(props.initialAiKeys ?? []));

  const applyVoice = (v: VoiceApplied) => {
    setSaved(false);
    setError(null);
    setAnswers((a) => ({ ...a, ...v.answers }));
    setAiKeys(new Set(v.filledKeys));
    if (v.note) setNote((n) => (n.trim() ? (n.includes(v.note) ? n : `${n.trim()}\n${v.note}`) : v.note).slice(0, 4000));
  };

  const set = (key: string, v: AnswerValue) => {
    setSaved(false);
    setAnswers((a) => ({ ...a, [key]: v }));
    setAiKeys((k) => { if (!k.has(key)) return k; const next = new Set(k); next.delete(key); return next; });
  };

  const send = (final: boolean) => {
    setError(null);
    setSaved(false);
    if (final) {
      const missing = missingRequired(props.questions, answers);
      if (missing.length) {
        setError({ message: "checkinClient.missing", field: missing[0] });
        document.getElementById(`q-${missing[0]}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
    }
    start(async () => {
      const res = await saveCheckinAction({ checkinId: props.id, answers, note, callRequested: call, final });
      if (!res.ok) {
        setError({ message: res.error, field: res.field });
        if (res.field) document.getElementById(`q-${res.field}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      if (final) router.push("/kunde/check-ins?sent=1");
      else { setSaved(true); router.refresh(); }
    });
  };

  const addFile = async (q: Question, file: File) => {
    setError(null);
    setUploading((n) => n + 1);
    const res = await uploadFile(file, q.kind === "photo" ? "checkin_image" : "checkin_file", undefined, file.name);
    setUploading((n) => n - 1);
    if ("error" in res) { setError({ message: res.error, field: q.key }); return; }
    setMimes((m) => ({ ...m, [res.id]: res.mime }));
    setAnswers((a) => ({ ...a, [q.key]: [...((a[q.key] as string[] | undefined) ?? []), res.id] }));
  };
  const removeFile = async (q: Question, fileId: string) => {
    setAnswers((a) => ({ ...a, [q.key]: ((a[q.key] as string[] | undefined) ?? []).filter((x) => x !== fileId) }));
    await deleteFile(fileId);
  };

  return (
    <form onSubmit={(e) => { e.preventDefault(); send(true); }} className="space-y-4" noValidate>
      {props.voice && <VoiceCheckinPanel checkinId={props.id} offer={props.voice} onApply={applyVoice} />}
      <p className="text-sm text-fg-3">{t("checkinClient.voluntary")}</p>
      {props.questions.map((q, i) => (
        <Card key={q.key} id={`q-${q.key}`} className={cn("p-4", error?.field === q.key && "border-danger")} data-testid={`answer-${q.key}`}>
          <QuestionInput q={q} index={i} aiFilled={aiKeys.has(q.key)} value={answers[q.key]} onChange={(v) => set(q.key, v)} mimes={mimes}
            onAddFile={(f) => addFile(q, f)} onRemoveFile={(id) => removeFile(q, id)} invalid={error?.field === q.key} />
          {error?.field === q.key && <p role="alert" className="mt-2 text-sm text-danger">{t(error.message as MessageKey)}</p>}
        </Card>
      ))}
      {props.weekLines && (
        <Card className="space-y-3 border-gold/40 p-4" data-testid="checkin-week-preview">
          <div>
            <h2 className="flex items-center gap-2 font-semibold"><BarChart3 className="size-4 text-gold" aria-hidden />{t("smart.checkinPreview.title")}</h2>
            <p className="text-sm text-fg-2">{t("smart.checkinPreview.lead")}</p>
          </div>
          {props.weekLines.length ? (
            <>
              <ul className="list-disc space-y-1 pl-5 text-sm">{props.weekLines.map((l) => <li key={l}>{l}</li>)}</ul>
              <Button size="sm" variant="secondary" data-testid="checkin-week-add"
                onClick={() => { const add = props.weekLines!.join("\n"); setNote((n) => (n.includes(add) ? n : (n.trim() ? `${n.trim()}\n${add}` : add)).slice(0, 4000)); }}>
                {t("smart.checkinPreview.add")}
              </Button>
            </>
          ) : <p className="text-sm text-fg-3">{t("smart.checkinPreview.empty")}</p>}
        </Card>
      )}
      <Card className="space-y-3 p-4">
        <label htmlFor="ci-note" className="block text-sm font-medium">{t("checkinClient.note")} <span className="font-normal text-fg-3">({t("common.optional")})</span></label>
        <Textarea id="ci-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={4000} rows={3} />
        <Checkbox label={t("checkinClient.callRequest")} checked={call} onChange={(e) => setCall(e.target.checked)} />
      </Card>
      <p className="text-xs text-fg-3">{t("files.privacyHint")}</p>
      <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center justify-end gap-2 border-t border-line bg-bg/95 px-4 py-3 backdrop-blur pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        {error && !error.field && <Alert tone="danger" className="mr-auto py-2">{t(error.message as MessageKey)}</Alert>}
        {saved && <p role="status" className="mr-auto text-sm text-success">{t("checkinClient.draftSaved")}</p>}
        {props.status === "open" && (
          <Button variant="secondary" onClick={() => send(false)} loading={pending} disabled={uploading > 0}>{t("checkinClient.saveDraft")}</Button>
        )}
        <Button type="submit" loading={pending} disabled={uploading > 0}>{t("checkinClient.submit")}</Button>
      </div>
    </form>
  );
}

function QuestionInput({ q, index, aiFilled, value, onChange, mimes, onAddFile, onRemoveFile, invalid }: {
  q: Question; index: number; aiFilled?: boolean; value: AnswerValue | undefined; onChange: (v: AnswerValue) => void; mimes: Record<string, string>;
  onAddFile: (f: File) => Promise<void>; onRemoveFile: (id: string) => void; invalid: boolean;
}) {
  const { t } = useT();
  const id = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const label = (
    <span className="block text-sm font-medium">
      {index + 1}. {q.label}{q.required && <span className="ml-1 text-gold" aria-hidden>*</span>}
      {q.required && <span className="sr-only"> ({t("common.required")})</span>}
      {aiFilled && <AiFilledBadge />}
    </span>
  );
  const help = q.help ? <span id={`${id}-help`} className="mt-0.5 block text-xs text-fg-3">{q.help}</span> : null;
  const described = q.help ? `${id}-help` : undefined;

  if (q.kind === "number") {
    return (
      <div>
        <label htmlFor={id}>{label}</label>{help}
        <div className="mt-2 flex items-center gap-2">
          <Input id={id} type="number" inputMode="decimal" className="max-w-40" min={q.config.min} max={q.config.max} step={q.config.step ?? "any"}
            aria-invalid={invalid || undefined} aria-describedby={described} required={q.required}
            value={typeof value === "number" ? value : ""} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))} />
          {q.config.unit && <span className="text-sm text-fg-2">{q.config.unit}</span>}
        </div>
      </div>
    );
  }
  if (q.kind === "scale") {
    const min = q.config.min ?? 1;
    const max = q.config.max ?? 10;
    const step = q.config.step ?? 1;
    const opts: number[] = [];
    for (let v = min; v <= max + 1e-9 && opts.length <= 101; v += step) opts.push(Math.round(v * 100) / 100);
    return (
      <fieldset aria-describedby={described}>
        <legend>{label}</legend>{help}
        {opts.length <= 11 ? (
          <div role="radiogroup" className="mt-2 flex flex-wrap gap-1.5">
            {opts.map((v) => (
              <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(value === v ? null : v)}
                className={cn("size-11 rounded-lg border text-sm tabular-nums transition-colors", value === v ? "border-gold bg-gold text-on-gold" : "border-line hover:border-gold/60")}>
                {v}
              </button>
            ))}
          </div>
        ) : (
          <input type="range" min={min} max={max} step={step} value={typeof value === "number" ? value : min} aria-label={q.label}
            onChange={(e) => onChange(Number(e.target.value))} className="mt-3 w-full accent-[var(--cw-accent)]" />
        )}
        {(q.config.minLabel || q.config.maxLabel) && (
          <div className="mt-1 flex justify-between text-xs text-fg-3"><span>{q.config.minLabel}</span><span>{q.config.maxLabel}</span></div>
        )}
      </fieldset>
    );
  }
  if (q.kind === "short_text" || q.kind === "long_text") {
    const Comp = q.kind === "short_text" ? Input : Textarea;
    return (
      <div>
        <label htmlFor={id}>{label}</label>{help}
        <Comp id={id} className="mt-2" maxLength={q.kind === "short_text" ? 300 : 4000} aria-invalid={invalid || undefined} aria-describedby={described}
          value={typeof value === "string" ? value : ""} onChange={(e) => onChange(e.target.value)} />
      </div>
    );
  }
  if (q.kind === "yes_no") {
    return (
      <fieldset aria-describedby={described}>
        <legend>{label}</legend>{help}
        <div role="radiogroup" className="mt-2 flex gap-2">
          {[true, false].map((v) => (
            <button key={String(v)} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(value === v ? null : v)}
              className={cn("min-h-11 min-w-20 rounded-lg border px-4 text-sm", value === v ? "border-gold bg-gold text-on-gold" : "border-line hover:border-gold/60")}>
              {v ? t("common.yes") : t("common.no")}
            </button>
          ))}
        </div>
      </fieldset>
    );
  }
  if (q.kind === "single_choice" || q.kind === "multi_choice") {
    const selected = Array.isArray(value) ? value : [];
    const toggle = (c: string) => {
      if (q.kind === "single_choice") onChange(selected[0] === c ? [] : [c]);
      else onChange(selected.includes(c) ? selected.filter((x) => x !== c) : [...selected, c]);
    };
    return (
      <fieldset aria-describedby={described}>
        <legend>{label}</legend>{help}
        <div className="mt-2 space-y-1">
          {(q.config.choices ?? []).map((c) => (
            <label key={c} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 text-sm hover:bg-surface-2">
              <input type={q.kind === "single_choice" ? "radio" : "checkbox"} name={`${id}-choice`} checked={selected.includes(c)} onChange={() => toggle(c)}
                className="size-4 accent-[var(--cw-accent)]" />
              {c}
            </label>
          ))}
        </div>
      </fieldset>
    );
  }
  // Fotos / Dateien
  const ids = Array.isArray(value) ? value : [];
  return (
    <div>
      {label}{help}
      <ul className="mt-2 flex flex-wrap gap-2">
        {ids.map((fid) => (
          <li key={fid} className="relative">
            {(mimes[fid] ?? "").startsWith("image/") ? (
              // eslint-disable-next-line @next/next/no-img-element -- private Datei über signierte URL
              <img src={`/api/files/${fid}`} alt="" className="size-24 rounded-lg border border-line object-cover" />
            ) : (
              <a href={`/api/files/${fid}?download=1`} className="flex size-24 items-center justify-center rounded-lg border border-line text-xs">{t("files.open")}</a>
            )}
            <button type="button" onClick={() => onRemoveFile(fid)} aria-label={t("files.remove")}
              className="absolute -right-2 -top-2 flex size-8 items-center justify-center rounded-full border border-line bg-surface text-fg-2 hover:text-danger">
              <X className="size-4" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      {ids.length < 6 && (
        <>
          <input ref={fileInput} type="file" className="sr-only" id={id} data-testid={`file-${q.key}`}
            accept={q.kind === "photo" ? "image/jpeg,image/png,image/webp" : "image/jpeg,image/png,image/webp,application/pdf"}
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              setBusy(true);
              await onAddFile(f);
              setBusy(false);
              e.target.value = "";
            }} />
          <Button variant="secondary" size="sm" className="mt-2" loading={busy} onClick={() => fileInput.current?.click()}>
            {q.kind === "photo" ? <Camera className="size-4" aria-hidden /> : <Paperclip className="size-4" aria-hidden />}
            {busy ? t("files.uploading") : q.kind === "photo" ? t("checkinClient.addPhoto") : t("checkinClient.addFile")}
          </Button>
        </>
      )}
    </div>
  );
}
