"use client";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState } from "react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Alert } from "@/components/ui/feedback";
import { FormError, useFieldError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { forgotPasswordAction } from "../actions";

export function ForgotForm() {
  const { t } = useT();
  const [state, action, pending] = useActionState(forgotPasswordAction, initialState);
  const keep = useKeepForm(action, state);
  const fe = useFieldError(state.fieldErrors);
  if (state.ok) return <Alert tone="success">{t("auth.forgot.sent")}</Alert>;
  return (
    <form {...keep} className="space-y-4" noValidate>
      <FormError error={state.error} />
      <Field label={t("auth.login.email")} error={fe("email")}>
        {(p) => <Input {...p} name="email" type="email" autoComplete="email" required />}
      </Field>
      <Button type="submit" className="w-full" loading={pending}>{t("auth.forgot.submit")}</Button>
    </form>
  );
}
