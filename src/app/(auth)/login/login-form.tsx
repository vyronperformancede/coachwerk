"use client";
import { useKeepForm } from "@/components/ui/use-keep-form";
import Link from "next/link";
import { useActionState } from "react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { loginAction } from "../actions";

export function LoginForm({ next, passkeyAutofill = false }: { next?: string; passkeyAutofill?: boolean }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(loginAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="space-y-4" noValidate>
      <input type="hidden" name="next" value={next ?? ""} />
      <FormError error={state.error} />
      <Field label={t("auth.login.email")}>
        {(p) => <Input {...p} name="email" type="email" autoComplete={passkeyAutofill ? "username webauthn" : "email"} required defaultValue={state.data?.email} />}
      </Field>
      <Field label={t("auth.login.password")}>
        {(p) => <Input {...p} name="password" type="password" autoComplete="current-password" required />}
      </Field>
      <div className="flex justify-end">
        <Link href="/passwort-vergessen" className="text-sm text-gold hover:text-gold-light">{t("auth.login.forgot")}</Link>
      </div>
      <Button type="submit" className="w-full" loading={pending}>{t("auth.login.submit")}</Button>
    </form>
  );
}
