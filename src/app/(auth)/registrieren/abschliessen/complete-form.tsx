"use client";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState, useState } from "react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input } from "@/components/ui/form";
import { FormError, useFieldError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { AccountTypeChoice, TermsLabel } from "@/components/auth/account-type-choice";
import { completeSocialSignupAction } from "../../actions";
import { SignupSourceField } from "@/components/auth/signup-source";

export function CompleteSignupForm({ next, offerSelfTracking, initialType, defaultName, referralCode }: {
  next: string; offerSelfTracking: boolean; initialType: "coach" | "self"; defaultName: string; referralCode?: string;
}) {
  const { t } = useT();
  const [state, action, pending] = useActionState(completeSocialSignupAction, initialState);
  const keep = useKeepForm(action, state);
  const fe = useFieldError(state.fieldErrors);
  const [accountType, setAccountType] = useState<"coach" | "self">(offerSelfTracking ? initialType : "coach");
  const isSelf = offerSelfTracking && accountType === "self";
  return (
    <form {...keep} className="space-y-4" noValidate data-testid="complete-signup-form">
      <input type="hidden" name="next" value={next} />
      {referralCode && <input type="hidden" name="ref" value={referralCode} />}
      {offerSelfTracking ? <AccountTypeChoice value={accountType} onChange={setAccountType} /> : <input type="hidden" name="accountType" value="coach" />}
      {state.error && !state.fieldErrors && <FormError error={state.error} />}
      <Field label={t("auth.register.fullName")} error={fe("fullName")}>
        {(p) => <Input {...p} name="fullName" autoComplete="name" required defaultValue={state.data?.fullName ?? defaultName} />}
      </Field>
      <Checkbox name="adult" label={t("auth.register.adult")} error={fe("adult")} required />
      <Checkbox name="terms" required error={fe("terms")} label={<TermsLabel isSelf={isSelf} />} />
      {!next.startsWith("/einladung") && <SignupSourceField />}
      <Button type="submit" className="w-full" loading={pending}>{t("auth.social.completeSubmit")}</Button>
    </form>
  );
}
