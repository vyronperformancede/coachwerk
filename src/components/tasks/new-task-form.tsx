"use client";
import { useActionState, useEffect, useRef } from "react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { createTaskAction } from "@/app/app/aufgaben/actions";

export function NewTaskForm({ clientId }: { clientId?: string }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(createTaskAction, initialState);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok) ref.current?.reset(); }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-2">
      {clientId && <input type="hidden" name="client_id" value={clientId} />}
      <FormError error={state.error} />
      <label className="sr-only" htmlFor={`task-title-${clientId ?? "x"}`}>{t("tasks.taskTitle")}</label>
      <Input id={`task-title-${clientId ?? "x"}`} name="title" placeholder={t("tasks.new")} required maxLength={200} />
      <div className="grid grid-cols-2 gap-2">
        <label className="sr-only" htmlFor={`task-due-${clientId ?? "x"}`}>{t("tasks.due")}</label>
        <Input id={`task-due-${clientId ?? "x"}`} name="due_at" type="date" />
        <label className="sr-only" htmlFor={`task-prio-${clientId ?? "x"}`}>{t("tasks.priority")}</label>
        <Select id={`task-prio-${clientId ?? "x"}`} name="priority" defaultValue="normal">
          <option value="low">{t("tasks.priorities.low")}</option>
          <option value="normal">{t("tasks.priorities.normal")}</option>
          <option value="high">{t("tasks.priorities.high")}</option>
        </Select>
      </div>
      {clientId && (
        <>
          <label className="sr-only" htmlFor={`task-aud-${clientId}`}>{t("tasks.audience")}</label>
          <Select id={`task-aud-${clientId}`} name="audience" defaultValue="team">
            <option value="team">{t("tasks.audienceTeam")}</option>
            <option value="client">{t("tasks.audienceClient")}</option>
          </Select>
        </>
      )}
      <Button type="submit" size="sm" variant="secondary" className="w-full" loading={pending}>{t("common.create")}</Button>
    </form>
  );
}
