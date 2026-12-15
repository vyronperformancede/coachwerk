"use client";

import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState } from "react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { updateOrgPrivacyRequestAction } from "./actions";

export function OrgPrivacyStatusForm({ id, status }: { id: string; status: string }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(updateOrgPrivacyRequestAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <Select name="status" defaultValue={status} aria-label={t("admin.privacy.status")} className="w-44">
        {(["open", "in_progress", "completed", "rejected"] as const).map((s) => <option key={s} value={s}>{t(`admin.privacy.statuses.${s}`)}</option>)}
      </Select>
      <Button type="submit" size="sm" variant="secondary" disabled={pending}>{t("common.save")}</Button>
      <FormError error={state.error} />
    </form>
  );
}
