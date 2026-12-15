"use client";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState } from "react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { verifyMfaAction } from "../../actions";

export function MfaForm({ next }: { next?: string }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(verifyMfaAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="space-y-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <FormError error={state.error} />
      <Field label={t("auth.mfa.code")}>
        {(p) => <Input {...p} name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required autoFocus />}
      </Field>
      <Button type="submit" className="w-full" loading={pending}>{t("auth.mfa.verify")}</Button>
    </form>
  );
}
