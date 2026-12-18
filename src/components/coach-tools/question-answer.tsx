"use client";
import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/form";
import { answerQuestionAction } from "@/server/coach-tools-actions";

export function QuestionAnswerItem({ n, id, body, topic, date }: { n: number; id: string; body: string; topic: string; date: string }) {
  const { t } = useT();
  const [answer, setAnswer] = useState("");
  const [open, setOpen] = useState(false);
  const [busy, start] = useTransition();
  return (
    <li className="space-y-2 text-sm">
      <p><span className="mr-2 font-semibold text-gold">{n}.</span>{body}</p>
      <p className="text-xs text-fg-3">{topic} · {date}</p>
      {open ? (
        <div className="space-y-2">
          <Textarea value={answer} onChange={(e) => setAnswer(e.target.value)} rows={2} maxLength={1000} placeholder={t("coachTools.questions.answerPlaceholder")} aria-label={t("coachTools.questions.answerPlaceholder")} />
          <Button size="sm" loading={busy} onClick={() => start(async () => { await answerQuestionAction({ id, answer, reopen: false }); })}>{t("coachTools.questions.markAnswered")}</Button>
        </div>
      ) : (
        <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>{t("coachTools.questions.markAnswered")}</Button>
      )}
    </li>
  );
}
