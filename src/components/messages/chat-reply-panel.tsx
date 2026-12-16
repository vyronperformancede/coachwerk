"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { AlertTriangle, RefreshCw, Sparkles, X } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { suggestChatRepliesAction } from "@/server/chat-reply-actions";
import type { ChatReplySuggestions } from "@/lib/ai/chat-reply-prompt";

/**
 * KI-Antwortvorschläge im Stil des Coaches. Ein Klick auf „Übernehmen“ setzt den Text nur ins Eingabefeld –
 * gesendet wird erst, wenn der Coach selbst auf Senden drückt.
 */
export function ChatReplyPanel({ conversationId, state, onPick, onClose }: {
  conversationId: string; state: "ready" | "no_consent"; onPick: (text: string) => void; onClose: () => void;
}) {
  const { t } = useT();
  const [result, setResult] = useState<ChatReplySuggestions | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const started = useRef(false);

  const run = useCallback(() => {
    setError(null);
    start(async () => {
      const res = await suggestChatRepliesAction(conversationId);
      if (res.ok) setResult({ suggestions: res.suggestions, caution: res.caution });
      else { setResult(null); setError(res.error); }
    });
  }, [conversationId]);

  useEffect(() => {
    if (state !== "ready" || started.current) return;
    started.current = true;
    run();
  }, [state, run]);

  return (
    <section className="mb-2 rounded-lg border border-gold/40 bg-bg-2 p-3" aria-labelledby={`ai-reply-${conversationId}`} data-testid="chat-reply-panel">
      <div className="mb-2 flex items-center gap-2">
        <Sparkles className="size-4 shrink-0 text-gold" aria-hidden />
        <h2 id={`ai-reply-${conversationId}`} className="min-w-0 flex-1 text-sm font-semibold">{t("chatReply.title")}</h2>
        <button type="button" onClick={onClose} className="flex size-8 items-center justify-center rounded text-fg-2 hover:text-fg">
          <X className="size-4" aria-hidden /><span className="sr-only">{t("messages.cancel")}</span>
        </button>
      </div>

      {state === "no_consent" ? (
        <p className="text-sm text-fg-2">{t("chatReply.noConsentHint")}</p>
      ) : (
        <>
          {busy && <p role="status" className="py-2 text-sm text-fg-2">{t("chatReply.loading")}</p>}
          {error && !busy && (
            <div role="alert" className="space-y-2 text-sm">
              <p className="text-danger">{t(error as MessageKey)}</p>
              {error === "chatReply.errors.orgDisabled" && <Link href="/app/nachrichten/einstellungen#ki-antworten" className="text-gold underline">{t("chatReply.toSettings")}</Link>}
            </div>
          )}
          {result && !busy && (
            <div className="space-y-2">
              {result.caution && (
                <p className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 px-2 py-1.5 text-xs text-fg">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warning" aria-hidden />{result.caution}
                </p>
              )}
              <ul className="max-h-64 space-y-2 overflow-y-auto">
                {result.suggestions.map((s, i) => (
                  <li key={i} className="rounded-md border border-line bg-surface p-2" data-testid="chat-reply-suggestion">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-gold">{s.label}</p>
                    <p className="mt-1 whitespace-pre-wrap break-words text-sm text-fg">{s.text}</p>
                    <div className="mt-2 flex justify-end">
                      <Button size="sm" variant="secondary" onClick={() => onPick(s.text)}>{t("chatReply.use")}</Button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-fg-3">{t("chatReply.disclaimer")}</p>
            {!busy && (result || error) && (
              <button type="button" onClick={run} className="inline-flex min-h-9 items-center gap-1.5 text-xs text-gold hover:underline">
                <RefreshCw className="size-3.5" aria-hidden />{t("chatReply.again")}
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
