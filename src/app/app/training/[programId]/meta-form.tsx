"use client";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { updateProgramMetaAction } from "../actions";

export function ProgramMetaForm({ id, name, description, goal }: { id: string; name: string; description: string; goal: string }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(updateProgramMetaAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <FormError error={state.error} />
      {state.ok && state.message && <p role="status" className="text-sm text-success">{t(state.message as MessageKey)}</p>}
      <Field label={t("training.name")}>{(p) => <Input {...p} name="name" defaultValue={name} required maxLength={120} />}</Field>
      <Field label={t("training.goal")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="goal" defaultValue={goal} maxLength={200} />}</Field>
      <Field label={t("training.description")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="description" defaultValue={description} maxLength={4000} />}</Field>
      <Button type="submit" size="sm" variant="secondary" loading={pending}>{t("common.save")}</Button>
    </form>
  );
}
