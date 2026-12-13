"use client";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState } from "react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { acceptInvitationAction } from "./actions";

export function AcceptForm({ token, isClient }: { token: string; isClient: boolean }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(acceptInvitationAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="isClient" value={isClient ? "1" : "0"} />
      <FormError error={state.error} />
      {isClient && <Checkbox name="adult" required label={t("invitation.adult")} />}
      <Button type="submit" className="w-full" loading={pending}>{t("invitation.accept")}</Button>
    </form>
  );
}
