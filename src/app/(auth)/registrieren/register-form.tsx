"use client";
import Link from "next/link";
import { useActionState } from "react";
import { MailCheck } from "lucide-react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input } from "@/components/ui/form";
import { FormError, useFieldError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { registerAction } from "../actions";

export function RegisterForm({ next }: { next?: string }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(registerAction, initialState);
  const fe = useFieldError(state.fieldErrors);

  if (state.ok) {
    return (
      <div className="text-center" role="status">
        <MailCheck className="mx-auto mb-4 size-10 text-gold" aria-hidden />
        <h2 className="text-lg font-semibold">{t("auth.register.checkEmailTitle")}</h2>
        <p className="mt-2 text-sm text-fg-2">{t("auth.register.checkEmailText", { email: state.data?.email ?? "" })}</p>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="next" value={next ?? ""} />
      {state.error && !state.fieldErrors && <FormError error={state.error} />}
      <Field label={t("auth.register.fullName")} error={fe("fullName")}>
        {(p) => <Input {...p} name="fullName" autoComplete="name" required defaultValue={state.data?.fullName} />}
      </Field>
      <Field label={t("auth.register.email")} error={fe("email")}>
        {(p) => <Input {...p} name="email" type="email" autoComplete="email" required defaultValue={state.data?.email} />}
      </Field>
      <Field label={t("auth.register.password")} hint={t("auth.register.passwordHint")} error={fe("password")}>
        {(p) => <Input {...p} name="password" type="password" autoComplete="new-password" minLength={10} required />}
      </Field>
      <Field label={t("auth.register.passwordConfirm")} error={fe("passwordConfirm")}>
        {(p) => <Input {...p} name="passwordConfirm" type="password" autoComplete="new-password" required />}
      </Field>
      <Checkbox name="adult" label={t("auth.register.adult")} error={fe("adult")} required />
      <Checkbox
        name="terms"
        required
        error={fe("terms")}
        label={
          <>
            <Link href="/agb" className="text-gold underline underline-offset-2" target="_blank">{t("marketing.footer.terms")}</Link> ·{" "}
            <Link href="/avv" className="text-gold underline underline-offset-2" target="_blank">{t("marketing.footer.dpa")}</Link> ·{" "}
            <Link href="/datenschutz" className="text-gold underline underline-offset-2" target="_blank">{t("marketing.footer.privacy")}</Link> – {t("auth.register.terms")}
          </>
        }
      />
      <Button type="submit" className="w-full" loading={pending}>{t("auth.register.submit")}</Button>
    </form>
  );
}
