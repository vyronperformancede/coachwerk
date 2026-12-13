"use client";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState, useState } from "react";
import { Plus } from "lucide-react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { createNutritionPlanAction } from "./actions";

export function NewNutritionPlanForm({ template }: { template: boolean }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(createNutritionPlanAction, initialState);
  const keep = useKeepForm(action, state);
  const label = template ? t("nutrition.newTemplate") : t("nutrition.newPlan");
  if (!open) {
    return <div className="mb-4"><Button onClick={() => setOpen(true)}><Plus className="size-4" aria-hidden />{label}</Button></div>;
  }
  return (
    <Card className="mb-4 p-4">
      <form {...keep} className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <input type="hidden" name="template" value={template ? "1" : "0"} />
        <FormError error={state.error} />
        <Field label={t("training.name")} error={state.fieldErrors?.name ? t("errors.nameRequired") : undefined}>
          {(p) => <Input {...p} name="name" required maxLength={120} autoFocus />}
        </Field>
        <div className="flex gap-2">
          <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
          <Button type="submit" loading={pending}>{label}</Button>
        </div>
      </form>
    </Card>
  );
}
