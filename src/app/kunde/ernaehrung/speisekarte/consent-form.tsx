"use client";

import { useActionState } from "react";
import { useT } from "@/i18n/client";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { grantMenuScanConsentAction } from "@/server/menu-scan-actions";

/** Einwilligung in den Speisekarten-Scanner (einmalig; Widerruf über die Einwilligungsliste in den Einstellungen). */
export function MenuScanConsentForm() {
  const { t } = useT();
  const [state, action, pending] = useActionState(grantMenuScanConsentAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="space-y-3" data-testid="menu-consent-form">
      <FormError error={state.error} />
      <Checkbox name="accept" label={t("menuScan.consentAccept")} required />
      <Button type="submit" loading={pending}>{t("ai.consent.grant")}</Button>
    </form>
  );
}
