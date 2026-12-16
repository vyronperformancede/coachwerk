"use client";

import { useActionState } from "react";
import { useT } from "@/i18n/client";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Textarea } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { grantChatReplyConsentAction, saveReplyStyleAction, setOrgChatReplyAction } from "@/server/chat-reply-actions";

/** Aktivierung der KI-Antwortvorschläge für die Organisation (nur mit Bestätigung der Hinweise). */
export function OrgChatReplyForm({ enabled }: { enabled: boolean }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(setOrgChatReplyAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="space-y-3" data-testid="chat-reply-org-form">
      <FormError error={state.error} />
      <input type="hidden" name="enabled" value={enabled ? "0" : "1"} />
      {!enabled && <Checkbox name="accept" label={t("chatReply.settings.accept")} required />}
      <Button type="submit" variant={enabled ? "secondary" : "primary"} loading={pending}>{enabled ? t("ai.settings.disable") : t("ai.settings.enable")}</Button>
    </form>
  );
}

/** Persönliche Stil-Hinweise (optional). */
export function ReplyStyleForm({ notes }: { notes: string }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveReplyStyleAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="space-y-3" data-testid="chat-reply-style-form">
      <FormError error={state.error} />
      <Field label={t("chatReply.settings.styleLabel")} hint={t("chatReply.settings.styleHint")} optionalLabel={t("common.optional")}>
        {(p) => <Textarea {...p} name="notes" defaultValue={notes} maxLength={1000} rows={3} placeholder={t("chatReply.settings.stylePlaceholder")} />}
      </Field>
      <div className="flex items-center gap-3">
        <Button type="submit" variant="secondary" loading={pending}>{t("common.save")}</Button>
        {state.ok && <span role="status" className="text-sm text-success">{t("common.savedSuccess")}</span>}
      </div>
    </form>
  );
}

/** Einwilligung des Kunden. Widerruf über die Einwilligungsliste. */
export function ChatReplyConsentForm() {
  const { t } = useT();
  const [state, action, pending] = useActionState(grantChatReplyConsentAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="space-y-3" data-testid="chat-reply-consent-form">
      <FormError error={state.error} />
      <Checkbox name="accept" label={t("chatReply.consent.accept")} required />
      <Button type="submit" loading={pending}>{t("ai.consent.grant")}</Button>
    </form>
  );
}
