"use client";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState, useState } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { assignProgramAction } from "@/app/app/training/actions";

export function AssignProgramForm({ clientId, programs, defaultDate }: {
  clientId: string; programs: { id: string; name: string; is_template: boolean; client_id: string | null }[]; defaultDate: string;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(assignProgramAction, initialState);
  const keep = useKeepForm(action, state);
  if (!open) return <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>{t("training.assign.assign")}</Button>;
  return (
    <form {...keep} className="space-y-3 rounded-lg border border-line p-3">
      <input type="hidden" name="clientId" value={clientId} />
      <FormError error={state.error} />
      {state.ok && state.message && <p role="status" className="text-sm text-success">{t(state.message as MessageKey)}</p>}
      <Field label={t("training.assign.program")}>
        {(p) => (
          <Select {...p} name="programId" required>
            {programs.map((pr) => <option key={pr.id} value={pr.id}>{pr.name}{pr.is_template ? ` (${t("training.templates")})` : ""}</option>)}
          </Select>
        )}
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("training.assign.startDate")}>{(p) => <Input {...p} type="date" name="start_date" defaultValue={defaultDate} required />}</Field>
        <Field label={t("training.assign.endDate")} optionalLabel={t("common.optional")} error={state.fieldErrors?.end_date ? t("errors.validation") : undefined}>
          {(p) => <Input {...p} type="date" name="end_date" />}
        </Field>
      </div>
      <Checkbox name="repeat" label={t("training.assign.repeat")} />
      <Checkbox name="individual" label={<>{t("training.assign.individual")}<span className="block text-xs text-fg-3">{t("training.assign.individualHint")}</span></>} />
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
        <Button type="submit" size="sm" loading={pending}>{t("training.assign.assign")}</Button>
      </div>
    </form>
  );
}
