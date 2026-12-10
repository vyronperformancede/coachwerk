"use client";
import { useActionState, useEffect, useRef } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { TICKET_CATEGORIES, TICKET_STATUSES } from "@/lib/support";
import { adminReplyTicketAction, adminUpdateTicketAction, createTicketAction, replyTicketAction } from "@/server/support-actions";


export function NewTicketForm() {
  const { t } = useT();
  const [state, action, pending] = useActionState(createTicketAction, initialState);
  return (
    <form action={action} className="space-y-4">
      <FormError error={state.error} />
      <Alert tone="info">{t("support.privacyHint")}</Alert>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("support.category")}>{(p) => (
          <Select {...p} name="category" defaultValue="question">
            {TICKET_CATEGORIES.map((c) => <option key={c} value={c}>{t(`support.categories.${c}` as MessageKey)}</option>)}
          </Select>
        )}</Field>
        <Field label={t("support.priority")}>{(p) => (
          <Select {...p} name="priority" defaultValue="normal">
            {(["low", "normal", "high"] as const).map((c) => <option key={c} value={c}>{t(`support.priorities.${c}`)}</option>)}
          </Select>
        )}</Field>
      </div>
      <Field label={t("support.subject")}>{(p) => <Input {...p} name="subject" required minLength={3} maxLength={150} />}</Field>
      <Field label={t("support.message")} hint={t("support.messageHint")}>{(p) => <Textarea {...p} name="body" required maxLength={5000} className="min-h-40" />}</Field>
      <Button type="submit" loading={pending}>{t("support.submit")}</Button>
    </form>
  );
}

export function ReplyForm({ ticketId, admin = false }: { ticketId: string; admin?: boolean }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(admin ? adminReplyTicketAction : replyTicketAction, initialState);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok) ref.current?.reset(); }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-3">
      <FormError error={state.error} />
      {state.ok && <Alert tone="success">{t("support.replySent")}</Alert>}
      <input type="hidden" name="ticketId" value={ticketId} />
      <Field label={t("support.reply")}>{(p) => <Textarea {...p} name="body" required maxLength={5000} />}</Field>
      <Button type="submit" loading={pending}>{t("support.send")}</Button>
    </form>
  );
}

export function TicketAdminForm({ ticketId, status, priority }: { ticketId: string; status: string; priority: string }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(adminUpdateTicketAction, initialState);
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="ticketId" value={ticketId} />
      <Field label={t("support.status")}>{(p) => (
        <Select {...p} name="status" defaultValue={status} className="w-44">
          {TICKET_STATUSES.map((s) => <option key={s} value={s}>{t(`support.statuses.${s}`)}</option>)}
        </Select>
      )}</Field>
      <Field label={t("support.priority")}>{(p) => (
        <Select {...p} name="priority" defaultValue={priority} className="w-36">
          {(["low", "normal", "high", "urgent"] as const).map((s) => <option key={s} value={s}>{t(`support.priorities.${s}`)}</option>)}
        </Select>
      )}</Field>
      <Button type="submit" variant="secondary" loading={pending}>{t("common.save")}</Button>
      {state.error && <FormError error={state.error} />}
      {state.ok && <span role="status" className="text-sm text-success">{t("common.savedSuccess")}</span>}
    </form>
  );
}
