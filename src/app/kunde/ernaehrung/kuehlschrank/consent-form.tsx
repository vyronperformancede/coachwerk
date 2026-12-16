"use client";

import { useActionState } from "react";
import { useT } from "@/i18n/client";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { grantFridgeConsentAction } from "@/server/fridge-recipe-actions";

/** Einwilligung in das Kühlschrank-Rezept (einmalig; Widerruf über die Einwilligungsliste in den Einstellungen). */
export function FridgeConsentForm() {
  const { t } = useT();
  const [state, action, pending] = useActionState(grantFridgeConsentAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="space-y-3" data-testid="fridge-consent-form">
      <FormError error={state.error} />
      <Checkbox name="accept" label={t("fridge.consentAccept")} required />
      <Button type="submit" loading={pending}>{t("ai.consent.grant")}</Button>
    </form>
  );
}
