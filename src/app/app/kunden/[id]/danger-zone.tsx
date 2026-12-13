"use client";

import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState, useState } from "react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { deleteClientAction } from "../actions";

/** Endgültiges Löschen mit Eingabe des vollständigen Namens als Bestätigung. */
export function DeleteClientForm({ clientId, name }: { clientId: string; name: string }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(deleteClientAction, initialState);
  const keep = useKeepForm(action, state);
  if (!open) return <Button type="button" variant="ghost" className="text-danger hover:text-danger" onClick={() => setOpen(true)}>{t("clients.delete.button")}</Button>;
  return (
    <form {...keep} className="space-y-3" aria-label={t("clients.delete.button")}>
      <input type="hidden" name="id" value={clientId} />
      <FormError error={state.error} />
      <p className="text-sm text-fg-2">{t("clients.delete.warning")}</p>
      <Field label={t("clients.delete.confirmLabel", { name })}>{(p) => <Input {...p} name="confirm" required autoComplete="off" />}</Field>
      <div className="flex gap-2">
        <Button type="submit" variant="danger" loading={pending}>{t("clients.delete.submit")}</Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
      </div>
    </form>
  );
}
