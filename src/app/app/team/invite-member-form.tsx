"use client";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState } from "react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form";
import { FormError, useFieldError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { inviteTeamMemberAction } from "./actions";

export function InviteMemberForm() {
  const { t } = useT();
  const [state, action, pending] = useActionState(inviteTeamMemberAction, initialState);
  const keep = useKeepForm(action, state);
  const fe = useFieldError(state.fieldErrors);
  return (
    <form {...keep} className="space-y-4">
      <FormError error={state.error} />
      {state.ok && state.data?.link && (
        <Alert tone="success" title={t("clients.inviteLink")}>
          <span className="break-all">{state.data.link}</span>
          <span className="mt-1 block text-xs">{state.data.emailedTo ? t("clients.inviteEmailed", { email: state.data.emailedTo }) : t("clients.inviteEmailNotice")}</span>
        </Alert>
      )}
      <Field label={t("clients.email")} error={fe("email")}>
        {(p) => <Input {...p} name="email" type="email" required />}
      </Field>
      <Field label={t("team.role")}>
        {(p) => (
          <Select {...p} name="role" defaultValue="coach">
            {(["coach", "assistant_coach", "nutrition_coach", "staff"] as const).map((r) => <option key={r} value={r}>{t(`team.roles.${r}`)}</option>)}
          </Select>
        )}
      </Field>
      <Button type="submit" loading={pending}>{t("team.invite")}</Button>
    </form>
  );
}
