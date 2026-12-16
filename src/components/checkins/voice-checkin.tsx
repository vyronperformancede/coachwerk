"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Mic, Sparkles, Trash2 } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox, Textarea } from "@/components/ui/form";
import { Alert, Badge } from "@/components/ui/feedback";
import { FormError } from "@/components/ui/form-message";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { initialState } from "@/lib/action-state";
import { DictationButton } from "@/components/dictation/dictation-button";
import { MAX_TRANSCRIPT } from "@/lib/ai/voice-checkin-prompt";
import type { Answers } from "@/lib/checkins/questions";
import {
  discardVoiceNoteAction, fillCheckinFromVoiceAction, grantVoiceCheckinConsentAction, setOrgVoiceCheckinAction,
} from "@/server/voice-checkin-actions";

export type VoiceOffer = { state: "consent" | "ready"; summary: string | null; points: string[]; transcript: string | null } | null;

export interface VoiceApplied { answers: Answers; filledKeys: string[]; note: string }

/**
 * Kunde: Check-in einsprechen (Spracherkennung im Browser) oder tippen, dann füllt die KI die Fragen vor.
 * Es wird nichts eingereicht – der Kunde prüft die Antworten und tippt selbst auf „Einreichen“.
 */
export function VoiceCheckinPanel({ checkinId, offer, onApply }: { checkinId: string; offer: NonNullable<VoiceOffer>; onApply: (v: VoiceApplied) => void }) {
  const { t } = useT();
  const router = useRouter();
  const text = useRef<HTMLTextAreaElement>(null);
  const [transcript, setTranscript] = useState(offer.transcript ?? "");
  const [summary, setSummary] = useState<{ summary: string; points: string[] } | null>(offer.summary !== null ? { summary: offer.summary, points: offer.points } : null);
  const [info, setInfo] = useState<{ filled: number; note: boolean; redacted: boolean } | null>(null);
  const [error, setError] = useState<MessageKey>();
  const [pending, start] = useTransition();

  if (offer.state === "consent") return <VoiceConsentCard />;

  const fill = () => {
    setError(undefined);
    setInfo(null);
    start(async () => {
      const res = await fillCheckinFromVoiceAction({ checkinId, transcript: text.current?.value ?? transcript });
      if (!res.ok) { setError(res.error as MessageKey); return; }
      onApply({ answers: res.answers, filledKeys: res.filledKeys, note: res.note });
      setSummary({ summary: res.summary, points: res.points });
      setInfo({ filled: res.filledKeys.length, note: Boolean(res.note), redacted: res.redacted });
    });
  };
  const discard = () => start(async () => {
    await discardVoiceNoteAction(checkinId);
    setSummary(null);
    setInfo(null);
    setTranscript("");
    router.refresh();
  });

  return (
    <Card className="space-y-3 border-gold/40 p-4" data-testid="voice-checkin">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-gold/15 text-gold"><Mic className="size-5" aria-hidden /></span>
        <div className="min-w-0">
          <h2 className="font-semibold">{t("voiceCheckin.title")}</h2>
          <p className="text-sm text-fg-2">{t("voiceCheckin.intro")}</p>
        </div>
      </div>
      <label htmlFor="voice-text" className="block text-sm font-medium">{t("voiceCheckin.textLabel")}</label>
      <Textarea id="voice-text" ref={text} rows={4} maxLength={MAX_TRANSCRIPT} value={transcript} placeholder={t("voiceCheckin.placeholder")}
        onChange={(e) => setTranscript(e.target.value)} data-testid="voice-text" />
      <DictationButton target={text} mode="cloud" startLabel="voiceCheckin.speak" />
      <p className="text-xs text-fg-3">{t("voiceCheckin.typeHint")}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" onClick={fill} loading={pending} disabled={transcript.trim().length < 15} data-testid="voice-fill">
          <Sparkles className="size-4" aria-hidden />{pending ? t("voiceCheckin.filling") : t("voiceCheckin.fill")}
        </Button>
        {summary && (
          <Button type="button" variant="ghost" size="sm" onClick={discard} disabled={pending}><Trash2 className="size-4" aria-hidden />{t("voiceCheckin.discard")}</Button>
        )}
      </div>
      {error && <Alert tone="danger">{t(error)}</Alert>}
      {info && (
        <div role="status" className="space-y-1 text-sm">
          <p className="text-success">{info.filled ? t("voiceCheckin.filled", { count: info.filled }) : t("voiceCheckin.filledNone")}</p>
          {info.note && <p className="text-fg-2">{t("voiceCheckin.noteAdded")}</p>}
          {info.redacted && <p className="text-fg-2">{t("voiceCheckin.redacted")}</p>}
        </div>
      )}
      {summary && summary.summary && (
        <div className="rounded-lg border border-line bg-surface-2 p-3 text-sm" data-testid="voice-summary">
          <p className="mb-1 text-xs font-medium uppercase tracking-wide text-fg-3">{t("voiceCheckin.summaryTitle")}</p>
          <p className="text-fg-2">{summary.summary}</p>
          {summary.points.length > 0 && <ul className="mt-2 list-disc space-y-0.5 pl-5 text-fg-2">{summary.points.map((p) => <li key={p}>{p}</li>)}</ul>}
          <p className="mt-2 text-xs text-fg-3">{t("voiceCheckin.summaryHint")}</p>
        </div>
      )}
      <p className="text-xs text-fg-3">{t("voiceCheckin.disclaimer")}</p>
    </Card>
  );
}

/** Einwilligung direkt im Check-in anbieten (freiwillig; ohne Einwilligung wie gewohnt ausfüllen). */
function VoiceConsentCard() {
  const { t } = useT();
  const router = useRouter();
  const [state, action, pending] = useActionState(grantVoiceCheckinConsentAction, initialState);
  const keep = useKeepForm(action, state);
  useEffect(() => { if (state.ok) router.refresh(); }, [state.ok, router]);
  return (
    <Card className="space-y-3 p-4" data-testid="voice-consent">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-gold/15 text-gold"><Mic className="size-5" aria-hidden /></span>
        <div className="min-w-0">
          <h2 className="font-semibold">{t("voiceCheckin.consent.title")}</h2>
          <p className="text-sm text-fg-2">{t("voiceCheckin.consent.text")}</p>
        </div>
      </div>
      <VoiceConsentFields pending={pending} keep={keep} error={state.error} />
      <p className="text-xs text-fg-3">{t("voiceCheckin.consent.later")}</p>
    </Card>
  );
}

function VoiceConsentFields({ pending, keep, error }: { pending: boolean; keep: ReturnType<typeof useKeepForm>; error?: string }) {
  const { t } = useT();
  return (
    <form {...keep} className="space-y-3">
      <FormError error={error} />
      <Checkbox name="accept" label={t("voiceCheckin.consent.accept")} required />
      <Button type="submit" loading={pending}>{t("voiceCheckin.consent.grant")}</Button>
    </form>
  );
}

/** Einwilligung in den Kunden-Einstellungen. */
export function VoiceCheckinConsentForm() {
  const [state, action, pending] = useActionState(grantVoiceCheckinConsentAction, initialState);
  const keep = useKeepForm(action, state);
  return <VoiceConsentFields pending={pending} keep={keep} error={state.error} />;
}

/** Aktivierung durch die Organisation (Inhaber/Admin). */
export function VoiceCheckinActivateForm({ enabled }: { enabled: boolean }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(setOrgVoiceCheckinAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="space-y-3" data-testid="voice-activate">
      <FormError error={state.error} />
      <input type="hidden" name="enabled" value={enabled ? "0" : "1"} />
      {!enabled && <Checkbox name="accept" label={t("voiceCheckin.settings.accept")} required />}
      <Button type="submit" variant={enabled ? "secondary" : "primary"} loading={pending}>{enabled ? t("voiceCheckin.settings.disable") : t("voiceCheckin.settings.enable")}</Button>
    </form>
  );
}

/** Kleines Kennzeichen an vorausgefüllten Fragen. */
export function AiFilledBadge() {
  const { t } = useT();
  return <Badge tone="gold" className="ml-2 align-middle"><Sparkles className="mr-1 inline size-3" aria-hidden />{t("voiceCheckin.aiBadge")}</Badge>;
}
