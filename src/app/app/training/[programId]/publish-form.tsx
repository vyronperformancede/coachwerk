"use client";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState } from "react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { publishVersionAction } from "../actions";
import { useSaveStatus } from "@/lib/save-status";

export function PublishForm({ versionId, programId, defaultDate }: { versionId: string; programId: string; defaultDate: string }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(publishVersionAction, initialState);
  const keep = useKeepForm(action, state);
  const status = useSaveStatus();
  const blocked = status !== "saved";
  return (
    <Card>
      <CardHeader title={t("training.editor.publishTitle")} />
      <CardBody>
        <form {...keep} className="space-y-3">
          <input type="hidden" name="versionId" value={versionId} />
          <input type="hidden" name="programId" value={programId} />
          <FormError error={state.error} />
          <Field label={t("training.editor.effectiveFrom")}>{(p) => <Input {...p} type="date" name="effective_from" defaultValue={defaultDate} required />}</Field>
          <Field label={t("training.editor.changeNote")} hint={t("coachTools.planDiff.coachHint")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="note" maxLength={500} />}</Field>
          <Button type="submit" loading={pending} disabled={blocked} className="w-full">{t("training.editor.publish")}</Button>
        </form>
      </CardBody>
    </Card>
  );
}
