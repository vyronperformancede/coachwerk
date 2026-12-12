"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { Dumbbell, MailCheck, Users } from "lucide-react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input } from "@/components/ui/form";
import { FormError, useFieldError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { registerAction } from "../actions";

export function RegisterForm({ next, offerSelfTracking = false, initialType = "coach", referralCode }: { next?: string; offerSelfTracking?: boolean; initialType?: "coach" | "self"; referralCode?: string }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(registerAction, initialState);
  const fe = useFieldError(state.fieldErrors);
  const [accountType, setAccountType] = useState<"coach" | "self">(initialType);
  const isSelf = offerSelfTracking && accountType === "self";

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
      {referralCode && <input type="hidden" name="ref" value={referralCode} />}
      {offerSelfTracking ? (
        <fieldset>
          <legend className="mb-2 text-sm font-medium">{t("auth.register.accountType")}</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {([
              { value: "self", icon: Dumbbell, title: t("auth.register.typeSelf"), text: t("auth.register.typeSelfText") },
              { value: "coach", icon: Users, title: t("auth.register.typeCoach"), text: t("auth.register.typeCoachText") },
            ] as const).map((o) => (
              <label
                key={o.value}
                className="flex cursor-pointer gap-3 rounded-[var(--radius-card)] border border-line bg-surface-2 p-3 text-sm has-[:checked]:border-gold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-gold"
              >
                <input
                  type="radio"
                  name="accountType"
                  value={o.value}
                  checked={accountType === o.value}
                  onChange={() => setAccountType(o.value)}
                  className="sr-only"
                />
                <o.icon className="mt-0.5 size-5 shrink-0 text-gold" aria-hidden />
                <span>
                  <span className="block font-semibold">{o.title}</span>
                  <span className="mt-0.5 block text-fg-2">{o.text}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : (
        <input type="hidden" name="accountType" value="coach" />
      )}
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
            <Link href={isSelf ? "/nutzungsbedingungen" : "/agb"} className="text-gold underline underline-offset-2" target="_blank">{t(isSelf ? "marketing.footer.consumerTerms" : "marketing.footer.terms")}</Link> ·{" "}
            {!isSelf && (
              <>
                <Link href="/avv" className="text-gold underline underline-offset-2" target="_blank">{t("marketing.footer.dpa")}</Link> ·{" "}
              </>
            )}
            <Link href="/datenschutz" className="text-gold underline underline-offset-2" target="_blank">{t("marketing.footer.privacy")}</Link> – {t(isSelf ? "auth.register.termsSelf" : "auth.register.terms")}
          </>
        }
      />
      <Button type="submit" className="w-full" loading={pending}>{t("auth.register.submit")}</Button>
    </form>
  );
}
