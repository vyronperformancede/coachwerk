"use client";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState, useState } from "react";
import { MailCheck } from "lucide-react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input } from "@/components/ui/form";
import { SignupSourceField, type Utm } from "@/components/auth/signup-source";
import { FormError, useFieldError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { registerAction } from "../actions";
import { AccountTypeChoice, TermsLabel } from "@/components/auth/account-type-choice";
import { OAuthButtons } from "@/components/auth/oauth-buttons";
import type { OAuthProvider } from "@/lib/oauth";

export function RegisterForm({ next, offerSelfTracking = false, initialType = "coach", referralCode, oauthProviders = [], utm }: { next?: string; offerSelfTracking?: boolean; initialType?: "coach" | "self"; referralCode?: string; oauthProviders?: OAuthProvider[]; utm?: Utm }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(registerAction, initialState);
  const keep = useKeepForm(action, state);
  const fe = useFieldError(state.fieldErrors);
  const [accountType, setAccountType] = useState<"coach" | "self">(initialType);
  const isSelf = offerSelfTracking && accountType === "self";
  // Google/Apple erst nach Alters- und AGB-Bestätigung (gleiche Haken wie bei E-Mail, daher oben im Formular).
  const [adult, setAdult] = useState(false);
  const [terms, setTerms] = useState(false);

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
    <form {...keep} className="space-y-4" noValidate>
      <input type="hidden" name="next" value={next ?? ""} />
      {referralCode && <input type="hidden" name="ref" value={referralCode} />}
      {offerSelfTracking ? (
        <AccountTypeChoice value={accountType} onChange={setAccountType} />
      ) : (
        <input type="hidden" name="accountType" value="coach" />
      )}
      <Checkbox name="adult" label={t("auth.register.adult")} error={fe("adult")} required checked={adult} onChange={(e) => setAdult(e.target.checked)} />
      <Checkbox
        name="terms"
        required
        error={fe("terms")}
        label={<TermsLabel isSelf={isSelf} />}
        checked={terms}
        onChange={(e) => setTerms(e.target.checked)}
      />
      <OAuthButtons providers={oauthProviders} next={next} accountType={offerSelfTracking ? accountType : undefined} consentMissing={!(adult && terms)} className="pt-2" />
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
      {!next?.startsWith("/einladung") && <SignupSourceField utm={utm} />}
      <Button type="submit" className="w-full" loading={pending}>{t("auth.register.submit")}</Button>
    </form>
  );
}
