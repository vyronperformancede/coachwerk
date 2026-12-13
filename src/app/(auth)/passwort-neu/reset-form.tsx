"use client";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState } from "react";
import { useT } from "@/i18n/client";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Alert } from "@/components/ui/feedback";
import { FormError, useFieldError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { resetPasswordAction } from "../actions";

export function ResetForm() {
  const { t } = useT();
  const [state, action, pending] = useActionState(resetPasswordAction, initialState);
  const keep = useKeepForm(action, state);
  const fe = useFieldError(state.fieldErrors);
  if (state.ok)
    return (
      <div className="space-y-4">
        <Alert tone="success">{t("auth.reset.done")}</Alert>
        <ButtonLink href="/app" className="w-full">{t("nav.dashboard")}</ButtonLink>
      </div>
    );
  return (
    <form {...keep} className="space-y-4" noValidate>
      <FormError error={state.error} />
      <Field label={t("auth.register.password")} hint={t("auth.register.passwordHint")} error={fe("password")}>
        {(p) => <Input {...p} name="password" type="password" autoComplete="new-password" required />}
      </Field>
      <Field label={t("auth.register.passwordConfirm")} error={fe("passwordConfirm")}>
        {(p) => <Input {...p} name="passwordConfirm" type="password" autoComplete="new-password" required />}
      </Field>
      <Button type="submit" className="w-full" loading={pending}>{t("auth.reset.submit")}</Button>
    </form>
  );
}
