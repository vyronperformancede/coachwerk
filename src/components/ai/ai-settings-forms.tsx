"use client";

import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState } from "react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { grantAiConsentAction, setOrgAiAssistantAction } from "@/server/ai-actions";

/** Aktivierung des KI-Assistenten für die Organisation (nur mit Bestätigung der Datenschutzhinweise). */
export function OrgAiSettingsForm({ enabled }: { enabled: boolean }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(setOrgAiAssistantAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="space-y-3" data-testid="ai-org-settings">
      <FormError error={state.error} />
      <input type="hidden" name="enabled" value={enabled ? "0" : "1"} />
      {!enabled && <Checkbox name="accept" label={t("ai.settings.accept")} required />}
      <Button type="submit" variant={enabled ? "secondary" : "primary"} loading={pending}>{enabled ? t("ai.settings.disable") : t("ai.settings.enable")}</Button>
    </form>
  );
}

/** Einwilligung des Kunden (Gesundheitsdaten, Art. 9 DSGVO). Widerruf über die Einwilligungsliste. */
export function AiConsentForm() {
  const { t } = useT();
  const [state, action, pending] = useActionState(grantAiConsentAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="space-y-3" data-testid="ai-consent-form">
      <FormError error={state.error} />
      <Checkbox name="accept" label={t("ai.consent.accept")} required />
      <Button type="submit" loading={pending}>{t("ai.consent.grant")}</Button>
    </form>
  );
}
