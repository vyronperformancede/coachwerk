"use client";
import { useActionState } from "react";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { Alert } from "@/components/ui/feedback";
import { initialState } from "@/lib/action-state";
import { createSubstitutionAction, saveHandoverAction } from "./actions";

interface Member { id: string; name: string }

export function CreateSubstitutionForm({ me, absentOptions, substituteOptions, today }: {
  me: string; absentOptions: Member[] | null; substituteOptions: Member[]; today: string;
}) {
  const { t } = useT();
  const [state, action, pending] = useActionState(createSubstitutionAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="space-y-4" data-testid="substitution-form">
      <FormError error={state.error} />
      {state.ok && state.message && <Alert tone="success">{t(state.message as MessageKey)}</Alert>}
      {absentOptions ? (
        <Field label={t("substitution.absent")}>{(p) => (
          <Select {...p} name="absent" defaultValue={me}>
            {absentOptions.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </Select>
        )}</Field>
      ) : <input type="hidden" name="absent" value={me} />}
      <Field label={t("substitution.substitute")} hint={t("substitution.substituteHint")}>{(p) => (
        <Select {...p} name="substitute" required defaultValue="">
          <option value="" disabled>–</option>
          {substituteOptions.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </Select>
      )}</Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("substitution.from")}>{(p) => <Input {...p} type="date" name="from" required min={today} defaultValue={today} />}</Field>
        <Field label={t("substitution.to")}>{(p) => <Input {...p} type="date" name="to" required min={today} />}</Field>
      </div>
      <p className="-mt-2 text-xs text-fg-3">{t("substitution.periodHint")}</p>
      <fieldset>
        <legend className="text-sm font-medium">{t("substitution.scope")}</legend>
        <Checkbox name="chat" defaultChecked label={t("substitution.coverChat")} />
        <Checkbox name="checkins" defaultChecked label={t("substitution.coverCheckins")} />
        <Checkbox name="notify" defaultChecked label={<>{t("substitution.notifyClients")}<span className="block text-xs text-fg-3">{t("substitution.notifyHint")}</span></>} />
      </fieldset>
      <Field label={t("substitution.briefing")} optionalLabel={t("common.optional")} hint={t("substitution.briefingHint")}>
        {(p) => <Textarea {...p} name="briefing" maxLength={2000} rows={3} />}
      </Field>
      <Button type="submit" loading={pending}>{t("substitution.create")}</Button>
    </form>
  );
}

export function HandoverForm({ id, coach, note }: { id: string; coach: string; note: string | null }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveHandoverAction, initialState);
  const keep = useKeepForm(action, state, { resetOnSuccess: false });
  return (
    <form {...keep} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <FormError error={state.error} />
      {state.ok && state.message && <Alert tone="success">{t(state.message as MessageKey)}</Alert>}
      <Field label={t("substitution.handoverLabel", { coach })} hint={t("substitution.handoverHint", { coach })}>
        {(p) => <Textarea {...p} name="note" maxLength={4000} rows={4} defaultValue={note ?? ""} />}
      </Field>
      <Button type="submit" variant="secondary" size="sm" loading={pending}>{t("substitution.saveHandover")}</Button>
    </form>
  );
}
