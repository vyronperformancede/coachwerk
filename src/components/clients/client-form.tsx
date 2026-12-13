"use client";
import { useActionState } from "react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Alert } from "@/components/ui/feedback";
import { FormError, useFieldError } from "@/components/ui/form-message";
import { initialState, type ActionState } from "@/lib/action-state";
import { EXPERIENCE } from "@/lib/validation/clients";
import type { MessageKey } from "@/i18n/translate";

export interface ClientFormValues {
  id?: string;
  first_name?: string; last_name?: string; email?: string | null; phone?: string | null;
  coaching_start?: string | null; coaching_end?: string | null; follow_up_at?: string | null; birth_date?: string | null;
  goals?: string | null; training_experience?: string | null; tags?: string[];
}

export function ClientForm({
  action, initial, submitLabel,
}: { action: (s: ActionState, f: FormData) => Promise<ActionState>; initial?: ClientFormValues; submitLabel: string }) {
  const { t } = useT();
  const [state, formAction, pending] = useActionState(action, initialState);
  const fe = useFieldError(state.fieldErrors);
  const v = (k: keyof ClientFormValues) => (state.data?.[k] as string | undefined) ?? (initial?.[k] as string | undefined) ?? "";
  return (
    <form action={formAction} className="space-y-5" noValidate>
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}
      <FormError error={state.error} />
      {state.ok && state.message && <Alert tone="success">{t(state.message as MessageKey)}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("clients.firstName")} error={fe("first_name")}>
          {(p) => <Input {...p} name="first_name" required maxLength={80} defaultValue={v("first_name")} autoComplete="off" />}
        </Field>
        <Field label={t("clients.lastName")} error={fe("last_name")}>
          {(p) => <Input {...p} name="last_name" maxLength={80} defaultValue={v("last_name")} autoComplete="off" />}
        </Field>
        <Field label={t("clients.email")} optionalLabel={t("common.optional")} error={fe("email")}>
          {(p) => <Input {...p} name="email" type="email" maxLength={254} defaultValue={v("email")} autoComplete="off" />}
        </Field>
        <Field label={t("clients.phone")} optionalLabel={t("common.optional")} error={fe("phone")}>
          {(p) => <Input {...p} name="phone" type="tel" maxLength={40} defaultValue={v("phone")} autoComplete="off" />}
        </Field>
        <Field label={t("clients.start")} optionalLabel={t("common.optional")} error={fe("coaching_start")}>
          {(p) => <Input {...p} name="coaching_start" type="date" defaultValue={v("coaching_start")} />}
        </Field>
        <Field label={t("clients.end")} optionalLabel={t("common.optional")} error={fe("coaching_end")}>
          {(p) => <Input {...p} name="coaching_end" type="date" defaultValue={v("coaching_end")} />}
        </Field>
        <Field label={t("clients.experience")} optionalLabel={t("common.optional")}>
          {(p) => (
            <Select {...p} name="training_experience" defaultValue={v("training_experience")}>
              <option value="">{t("common.none")}</option>
              {EXPERIENCE.map((e) => <option key={e} value={e}>{t(`clients.experienceOptions.${e}`)}</option>)}
            </Select>
          )}
        </Field>
        <Field label={t("clients.followUp")} optionalLabel={t("common.optional")}>
          {(p) => <Input {...p} name="follow_up_at" type="date" defaultValue={v("follow_up_at")} />}
        </Field>
        <Field label={t("clients.birthDate")} hint={t("clients.birthDateHint")} optionalLabel={t("common.optional")} error={fe("birth_date")}>
          {(p) => <Input {...p} name="birth_date" type="date" min="1900-01-01" max={new Date().toISOString().slice(0, 10)} defaultValue={v("birth_date")} />}
        </Field>
      </div>
      <Field label={t("clients.goals")} optionalLabel={t("common.optional")}>
        {(p) => <Textarea {...p} name="goals" maxLength={4000} defaultValue={v("goals")} />}
      </Field>
      <Field label={t("clients.tags")} hint={t("clients.tagsHint")} optionalLabel={t("common.optional")}>
        {(p) => <Input {...p} name="tags" defaultValue={(state.data?.tags as string | undefined) ?? initial?.tags?.join(", ") ?? ""} />}
      </Field>
      <div className="flex justify-end">
        <Button type="submit" loading={pending}>{submitLabel}</Button>
      </div>
    </form>
  );
}
