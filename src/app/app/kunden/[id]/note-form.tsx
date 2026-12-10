"use client";
import { useActionState, useEffect, useRef } from "react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { addNoteAction } from "../actions";

export function NoteForm({ clientId, canInternal }: { clientId: string; canInternal: boolean }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(addNoteAction, initialState);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok) ref.current?.reset(); }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-3">
      <input type="hidden" name="clientId" value={clientId} />
      <FormError error={state.error} />
      <label htmlFor="note-body" className="sr-only">{t("clients.addNote")}</label>
      <Textarea id="note-body" name="body" placeholder={t("clients.notePlaceholder")} required maxLength={10000} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <fieldset className="flex gap-4 text-sm text-fg-2">
          <legend className="sr-only">{t("clients.notes")}</legend>
          {canInternal && (
            <label className="flex min-h-11 items-center gap-2"><input type="radio" name="visibility" value="internal" defaultChecked className="accent-[var(--cw-accent)]" />{t("clients.internalNote")}</label>
          )}
          <label className="flex min-h-11 items-center gap-2"><input type="radio" name="visibility" value="shared" defaultChecked={!canInternal} className="accent-[var(--cw-accent)]" />{t("clients.sharedNote")}</label>
        </fieldset>
        <Button type="submit" size="sm" loading={pending}>{t("clients.addNote")}</Button>
      </div>
    </form>
  );
}
