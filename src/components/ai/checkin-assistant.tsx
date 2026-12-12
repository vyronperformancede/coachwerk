"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/form";
import { Alert, Badge } from "@/components/ui/feedback";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import type { CheckinAiOutput } from "@/lib/ai/checkin-prompt";
import { generateCheckinAssistAction } from "@/server/ai-actions";
import { addCheckinFeedbackAction } from "@/app/app/check-ins/actions";

/**
 * KI-Entwurf zu einem Check-in. Nur Entwurf im Browser: nichts wird gespeichert oder automatisch gesendet.
 * Der Antwortentwurf wird erst nach Bearbeitung/Prüfung per Klick als normales Feedback gesendet.
 */
export function CheckinAssistant({ checkinId }: { checkinId: string }) {
  const { t } = useT();
  const router = useRouter();
  const [draft, setDraft] = useState<CheckinAiOutput | null>(null);
  const [reply, setReply] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const [sendError, setSendError] = useState<string>();
  const [sending, startSend] = useTransition();
  const [sent, setSent] = useState(false);

  // Versand erst nach ausdrücklichem Klick des Coaches (geprüfter, ggf. bearbeiteter Text)
  const send = (form: FormData) => {
    setSendError(undefined);
    startSend(async () => {
      const res = await addCheckinFeedbackAction(initialState, form);
      if (!res.ok) { setSendError(res.error ?? "errors.generic"); return; }
      setSent(true); setDraft(null); setReply("");
      router.refresh();
    });
  };

  const generate = () => {
    setError(undefined); setSent(false);
    start(async () => {
      const res = await generateCheckinAssistAction(checkinId);
      if (!res.ok) { setError(res.error); return; }
      setDraft(res.draft);
      setReply(res.draft.reply_draft);
    });
  };

  return (
    <div className="space-y-4" data-testid="ai-assistant">
      <p className="text-sm text-fg-2">{t("ai.panel.intro")}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" onClick={generate} loading={pending} variant={draft ? "secondary" : "primary"}>
          <Sparkles className="size-4" aria-hidden />{draft ? t("ai.panel.regenerate") : t("ai.panel.generate")}
        </Button>
        {pending && <span className="text-sm text-fg-3" role="status">{t("ai.panel.generating")}</span>}
      </div>
      {error && <Alert tone="warning">{t(error as MessageKey)}</Alert>}
      {sent && <Alert tone="success">{t("ai.panel.sent")}</Alert>}
      {draft && (
        <div className="space-y-4" data-testid="ai-draft">
          {draft.medical_flag && <Alert tone="warning">{t("ai.panel.medicalFlag")}</Alert>}
          <section>
            <h3 className="mb-1 text-sm font-semibold">{t("ai.panel.summary")}</h3>
            <p className="whitespace-pre-wrap text-sm text-fg-2">{draft.summary}</p>
          </section>
          {draft.highlights.length > 0 && (
            <section>
              <h3 className="mb-1 text-sm font-semibold">{t("ai.panel.highlights")}</h3>
              <ul className="list-disc space-y-1 pl-5 text-sm text-fg-2">{draft.highlights.map((h, i) => <li key={i}>{h}</li>)}</ul>
            </section>
          )}
          {draft.plan_suggestions.length > 0 && (
            <section>
              <h3 className="mb-1 text-sm font-semibold">{t("ai.panel.suggestions")}</h3>
              <ul className="space-y-2">
                {draft.plan_suggestions.map((s, i) => (
                  <li key={i} className="rounded-lg border border-line p-3 text-sm">
                    <Badge tone="gold">{t(`ai.panel.area.${s.area}` as MessageKey)}</Badge>
                    <p className="mt-1 text-fg">{s.suggestion}</p>
                    <p className="mt-1 text-xs text-fg-3">{t("ai.panel.reason")}: {s.reason}</p>
                  </li>
                ))}
              </ul>
              <p className="mt-1 text-xs text-fg-3">{t("ai.panel.suggestionsHint")}</p>
            </section>
          )}
          <form action={send} className="space-y-2">
            <input type="hidden" name="checkinId" value={checkinId} />
            <FormError error={sendError} />
            <Field label={t("ai.panel.reply")} hint={t("ai.panel.replyHint")}>
              {(p) => <Textarea {...p} name="body" rows={8} maxLength={8000} required value={reply} onChange={(e) => setReply(e.target.value)} />}
            </Field>
            <div className="flex justify-end"><Button type="submit" loading={sending}>{t("ai.panel.sendAsFeedback")}</Button></div>
          </form>
        </div>
      )}
      <p className="text-xs text-fg-3">{t("ai.panel.privacyNote")}</p>
    </div>
  );
}
