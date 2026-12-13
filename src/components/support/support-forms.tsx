"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Paperclip, X } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { SUPPORT_ACCEPT, SUPPORT_MAX_BYTES, SUPPORT_MAX_FILES, TICKET_CATEGORIES, TICKET_STATUSES } from "@/lib/support";
import type { ActionState } from "@/lib/action-state";
import { adminReplyTicketAction, adminUpdateTicketAction, createTicketAction, replyTicketAction } from "@/server/support-actions";


/** Dateien für den Anhang auswählen (Bilder/PDF, Größe und Anzahl werden im Browser vorgeprüft, verbindlich serverseitig). */
function AttachmentPicker({ files, setFiles, disabled }: { files: File[]; setFiles: (f: File[]) => void; disabled?: boolean }) {
  const { t } = useT();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string>();
  const add = (list: FileList | null) => {
    setError(undefined);
    const next = [...files];
    for (const f of Array.from(list ?? [])) {
      if (!SUPPORT_ACCEPT.split(",").includes(f.type)) { setError("files.errorType"); continue; }
      if (f.size > SUPPORT_MAX_BYTES) { setError("bizTools.support.tooLarge"); continue; }
      if (next.length >= SUPPORT_MAX_FILES) { setError("bizTools.support.tooMany"); break; }
      next.push(f);
    }
    setFiles(next);
    if (input.current) input.current.value = "";
  };
  return (
    <div className="space-y-2">
      <input ref={input} type="file" accept={SUPPORT_ACCEPT} multiple className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => add(e.target.files)} />
      <Button type="button" variant="secondary" size="sm" disabled={disabled || files.length >= SUPPORT_MAX_FILES} onClick={() => input.current?.click()}>
        <Paperclip className="size-4" aria-hidden />{t("bizTools.support.attach")}
      </Button>
      <p className="text-xs text-fg-3">{t("bizTools.support.attachHint", { n: SUPPORT_MAX_FILES })}</p>
      {error && <p role="alert" className="text-sm text-danger">{t(error as MessageKey)}</p>}
      {files.length > 0 && (
        <ul className="space-y-1" aria-label={t("bizTools.support.attachments")}>
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="flex items-center gap-2 text-sm">
              <FileText className="size-4 shrink-0 text-fg-3" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{f.name}</span>
              <span className="text-xs text-fg-3">{Math.max(1, Math.round(f.size / 1024))} KB</span>
              <button type="button" className="inline-flex size-9 items-center justify-center rounded-md text-fg-3 hover:text-danger" disabled={disabled}
                aria-label={t("bizTools.support.remove", { name: f.name })} onClick={() => setFiles(files.filter((_, j) => j !== i))}>
                <X className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Nach dem Absenden: Anhänge einzeln an die neue Nachricht hängen, dann zum Ticket wechseln bzw. neu laden. */
function useAttachmentUpload(state: ActionState, files: File[], onDone: (ticketId: string, failed: number) => void) {
  const [uploading, setUploading] = useState(false);
  const handled = useRef<string | null>(null);
  useEffect(() => {
    const ticketId = state.data?.ticketId;
    const messageId = state.data?.messageId;
    if (!state.ok || !ticketId || !messageId || handled.current === messageId) return;
    handled.current = messageId;
    setUploading(true);
    (async () => {
      let failed = 0;
      for (const f of files) {
        const form = new FormData();
        form.append("file", f, f.name);
        form.append("ticketId", ticketId);
        form.append("messageId", messageId);
        const res = await fetch("/api/support/attachments", { method: "POST", body: form, credentials: "same-origin" }).catch(() => null);
        if (!res?.ok) failed++;
      }
      setUploading(false);
      onDone(ticketId, failed);
    })();
    // onDone/files sind zum Zeitpunkt der erfolgreichen Aktion maßgeblich
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  return uploading;
}

export function NewTicketForm() {
  const { t } = useT();
  const router = useRouter();
  const [state, action, pending] = useActionState(createTicketAction, initialState);
  const [files, setFiles] = useState<File[]>([]);
  const uploading = useAttachmentUpload(state, files, (ticketId, failed) => router.push(`/app/support/${ticketId}${failed ? "?anhang=fehler" : ""}`));
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="withFiles" value={files.length ? "1" : "0"} />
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
      <AttachmentPicker files={files} setFiles={setFiles} disabled={pending || uploading} />
      <Button type="submit" loading={pending || uploading}>{t("support.submit")}</Button>
    </form>
  );
}

export function ReplyForm({ ticketId, admin = false }: { ticketId: string; admin?: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const [state, action, pending] = useActionState(admin ? adminReplyTicketAction : replyTicketAction, initialState);
  const [files, setFiles] = useState<File[]>([]);
  const [failed, setFailed] = useState(0);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok) ref.current?.reset(); }, [state]);
  const uploading = useAttachmentUpload(state, files, (_id, n) => { setFailed(n); setFiles([]); router.refresh(); });
  return (
    <form ref={ref} action={action} className="space-y-3">
      <FormError error={state.error} />
      {state.ok && !uploading && <Alert tone="success">{t("support.replySent")}</Alert>}
      {failed > 0 && <Alert tone="warning">{t("bizTools.support.uploadFailed")}</Alert>}
      <input type="hidden" name="ticketId" value={ticketId} />
      <input type="hidden" name="withFiles" value={files.length ? "1" : "0"} />
      <Field label={t("support.reply")}>{(p) => <Textarea {...p} name="body" required maxLength={5000} />}</Field>
      <AttachmentPicker files={files} setFiles={setFiles} disabled={pending || uploading} />
      <Button type="submit" loading={pending || uploading}>{t("support.send")}</Button>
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
