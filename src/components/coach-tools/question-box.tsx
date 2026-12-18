"use client";
import { useState, useTransition } from "react";
import { MessageCircleQuestion, Trash2 } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { formatDate } from "@/i18n/format";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Badge, EmptyState } from "@/components/ui/feedback";
import { Select, Textarea } from "@/components/ui/form";
import { addQuestionAction, deleteQuestionAction } from "@/server/coach-tools-actions";

export interface QuestionRow { id: string; body: string; topic: string; status: string; answer: string | null; created_at: string; answered_at: string | null }
const TOPICS = ["training", "nutrition", "progress", "health", "other"] as const;

export function QuestionBox({ rows }: { rows: QuestionRow[] }) {
  const { t, locale } = useT();
  const [body, setBody] = useState("");
  const [topic, setTopic] = useState<(typeof TOPICS)[number]>("training");
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const k = "coachTools.questions";
  return (
    <div className="space-y-4">
      <Card>
        <CardBody>
          <form className="space-y-3" data-testid="question-form" onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const r = await addQuestionAction({ body, topic });
              if (r.ok) { setBody(""); setError(null); } else setError(t(r.error as MessageKey));
            });
          }}>
            <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={3} maxLength={500} placeholder={t(`${k}.placeholder`)} aria-label={t(`${k}.placeholder`)} />
            <div className="flex flex-wrap items-center gap-2">
              <Select value={topic} onChange={(e) => setTopic(e.target.value as (typeof TOPICS)[number])} aria-label={t(`${k}.topic`)} className="w-44">
                {TOPICS.map((x) => <option key={x} value={x}>{t(`${k}.topics.${x}` as MessageKey)}</option>)}
              </Select>
              <Button type="submit" loading={busy} disabled={body.trim().length < 2}>{t(`${k}.add`)}</Button>
            </div>
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          </form>
        </CardBody>
      </Card>
      {rows.length === 0 ? <EmptyState icon={<MessageCircleQuestion className="size-6" aria-hidden />} title={t(`${k}.empty`)} /> : (
        <ul className="space-y-2" data-testid="question-list">
          {rows.map((q) => (
            <li key={q.id}>
              <Card>
                <CardBody className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={q.status === "open" ? "gold" : "success"}>{t(q.status === "open" ? `${k}.open` : `${k}.answered`)}</Badge>
                    <span className="text-xs text-fg-3">{t(`${k}.topics.${q.topic}` as MessageKey)} · {formatDate(q.created_at, locale)}</span>
                    {q.status === "open" && (
                      <button type="button" className="ml-auto inline-flex size-9 items-center justify-center rounded-lg text-fg-3 hover:text-danger" aria-label={t(`${k}.delete`)}
                        onClick={() => start(async () => { await deleteQuestionAction(q.id); })}>
                        <Trash2 className="size-4" aria-hidden />
                      </button>
                    )}
                  </div>
                  <p className="whitespace-pre-wrap text-sm">{q.body}</p>
                  {q.answer && (
                    <div className="rounded-lg border border-success/30 bg-success/5 p-3 text-sm">
                      <p className="text-xs font-medium text-success">{t(`${k}.answerFrom`)}</p>
                      <p className="whitespace-pre-wrap text-fg-2">{q.answer}</p>
                    </div>
                  )}
                </CardBody>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
