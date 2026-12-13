"use client";

import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Copy, Plus, Trash2 } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormError, useFieldError } from "@/components/ui/form-message";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { initialState } from "@/lib/action-state";
import {
  addLeadActivityAction, convertLeadAction, createLeadAction, deleteEmailTemplateAction, deleteLeadAction, deleteLeadActivityAction,
  deleteLeadFormAction, logLeadEmailAction, saveEmailTemplateAction, saveLeadAction, saveLeadFormAction, saveReferralCodeAction,
  setLeadStatusAction, toggleReferralCodeAction,
} from "@/server/lead-actions";

const STATUSES = ["new", "contacted", "call_scheduled", "offer_sent", "won", "rejected", "waitlist"] as const;
const KINDS = ["short_text", "long_text", "number", "yes_no", "single_choice", "multi_choice"] as const;
type Option = { id: string; name: string };

function Saved({ state }: { state: { ok?: boolean; message?: string } }) {
  const { t } = useT();
  return state.ok && state.message ? <p role="status" className="text-sm text-success">{t(state.message as MessageKey)}</p> : null;
}

interface LeadValues { id: string; first_name: string; last_name: string; email: string | null; phone: string | null; source: string; follow_up_at: string | null; assigned_user_id: string | null }

/** Anlegen (ohne lead) oder Bearbeiten der Kontaktdaten. */
export function LeadForm({ lead, team, me }: { lead?: LeadValues; team: Option[]; me: string }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(lead ? saveLeadAction : createLeadAction, initialState);
  const keep = useKeepForm(action, state);
  const err = useFieldError(state.fieldErrors);
  return (
    <form {...keep} className="space-y-4">
      <FormError error={state.error} />
      {lead && <input type="hidden" name="id" value={lead.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("leads.fields.firstName")} error={err("firstName")}>{(p) => <Input {...p} name="firstName" required maxLength={80} defaultValue={lead?.first_name} autoComplete="off" />}</Field>
        <Field label={t("leads.fields.lastName")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="lastName" maxLength={80} defaultValue={lead?.last_name} autoComplete="off" />}</Field>
        <Field label={t("leads.fields.email")} error={err("email")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} type="email" name="email" maxLength={200} defaultValue={lead?.email ?? ""} autoComplete="off" />}</Field>
        <Field label={t("leads.fields.phone")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} type="tel" name="phone" maxLength={40} defaultValue={lead?.phone ?? ""} autoComplete="off" />}</Field>
        <Field label={t("leads.fields.source")} hint={t("leads.fields.sourceHint")} error={err("source")}>{(p) => <Input {...p} name="source" maxLength={40} pattern="[a-z0-9_\-]+" defaultValue={lead?.source ?? "manual"} />}</Field>
        <Field label={t("leads.fields.followUp")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} type="date" name="followUp" defaultValue={lead?.follow_up_at ?? ""} />}</Field>
        <Field label={t("leads.fields.assignee")}>{(p) => (
          <Select {...p} name="assignee" defaultValue={lead ? lead.assigned_user_id ?? "" : me}>
            <option value="">{t("leads.fields.assigneeNone")}</option>
            {team.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </Select>
        )}</Field>
      </div>
      {!lead && <Field label={t("leads.fields.note")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="note" rows={3} maxLength={4000} />}</Field>}
      <div className="flex items-center justify-end gap-3">
        <Saved state={state} />
        <Button type="submit" loading={pending}>{lead ? t("common.save") : t("common.create")}</Button>
      </div>
    </form>
  );
}

export function LeadStatusSelect({ id, status }: { id: string; status: string }) {
  const { t } = useT();
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <div className="space-y-1">
      <Select aria-label={t("leads.fields.status")} value={status} disabled={busy} onChange={(e) => {
        const next = e.target.value;
        start(async () => { const r = await setLeadStatusAction(id, next); if (!r.ok) setError(r.error); else { setError(undefined); router.refresh(); } });
      }}>
        {STATUSES.map((s) => <option key={s} value={s}>{t(`leads.statuses.${s}`)}</option>)}
      </Select>
      {error && <p role="alert" className="text-xs text-danger">{t(error as MessageKey)}</p>}
    </div>
  );
}

export function LeadActivityForm({ leadId }: { leadId: string }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(addLeadActivityAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="space-y-3">
      <FormError error={state.error} />
      <input type="hidden" name="leadId" value={leadId} />
      <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
        <Field label={t("calendar.fields.kind")}>{(p) => (
          <Select {...p} name="kind" defaultValue="note">
            {(["note", "call", "email", "meeting"] as const).map((k) => <option key={k} value={k}>{t(`leads.detail.kinds.${k}`)}</option>)}
          </Select>
        )}</Field>
        <Field label={t("leads.detail.activityBody")}>{(p) => <Textarea {...p} name="body" rows={2} required maxLength={4000} />}</Field>
      </div>
      <div className="flex justify-end"><Button type="submit" size="sm" loading={pending}>{t("leads.detail.addActivity")}</Button></div>
    </form>
  );
}

export function DeleteActivityButton({ id, leadId }: { id: string; leadId: string }) {
  const { t } = useT();
  const router = useRouter();
  const [busy, start] = useTransition();
  return (
    <Button variant="ghost" size="sm" aria-label={t("common.delete")} loading={busy}
      onClick={() => start(async () => { const r = await deleteLeadActivityAction(id, leadId); if (r.ok) router.refresh(); })}>
      <Trash2 className="size-4" aria-hidden />
    </Button>
  );
}

export function ConvertLeadButton({ id }: { id: string }) {
  const { t } = useT();
  const [error, setError] = useState<string>();
  return (
    <div className="space-y-2">
      <ConfirmButton variant="secondary" size="md" label={t("leads.detail.convert")} question={t("leads.detail.convertText")} confirmLabel={t("leads.detail.convertConfirm")}
        onConfirm={async () => { const r = await convertLeadAction(id); if (r && !r.ok) setError(r.error); }} />
      {error && <p role="alert" className="text-sm text-danger">{t(error as MessageKey)}</p>}
    </div>
  );
}

export function DeleteLeadButton({ id }: { id: string }) {
  const { t } = useT();
  return <ConfirmButton label={t("leads.detail.delete")} question={t("leads.detail.deleteConfirm")} confirmLabel={t("common.delete")} onConfirm={() => deleteLeadAction(id)} />;
}

/** E-Mail über das eigene Mailprogramm (mailto) – die App versendet nichts selbst. */
export function LeadEmailComposer({ leadId, email, templates }: { leadId: string; email: string | null; templates: { id: string; name: string; subject: string; body: string }[] }) {
  const { t } = useT();
  const router = useRouter();
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [logged, setLogged] = useState(false);
  const [busy, start] = useTransition();
  if (!email) return <p className="text-sm text-fg-2">{t("leads.detail.noEmail")}</p>;
  const href = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return (
    <div className="space-y-3">
      <p className="text-xs text-fg-3">{t("leads.detail.emailText")}</p>
      {templates.length > 0 && (
        <Field label={t("leads.detail.template")}>{(p) => (
          <Select {...p} defaultValue="" onChange={(e) => {
            const tpl = templates.find((x) => x.id === e.target.value);
            setSubject(tpl?.subject ?? ""); setBody(tpl?.body ?? ""); setLogged(false);
          }}>
            <option value="">{t("leads.detail.templateNone")}</option>
            {templates.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </Select>
        )}</Field>
      )}
      <Field label={t("leads.templates.subject")}>{(p) => <Input {...p} value={subject} maxLength={200} onChange={(e) => setSubject(e.target.value)} />}</Field>
      <Field label={t("leads.templates.body")}>{(p) => <Textarea {...p} rows={5} value={body} maxLength={8000} onChange={(e) => setBody(e.target.value)} />}</Field>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {logged && <span role="status" className="text-sm text-success">{t("leads.detail.logged")}</span>}
        <Button variant="ghost" size="sm" disabled={!subject.trim()} loading={busy}
          onClick={() => start(async () => { const r = await logLeadEmailAction(leadId, subject); if (r.ok) { setLogged(true); router.refresh(); } })}>
          {t("leads.detail.logEmail")}
        </Button>
        <a href={href} className="inline-flex h-9 items-center rounded-lg bg-gold px-3 text-sm font-medium text-on-gold hover:bg-gold-light">{t("leads.detail.openMail")}</a>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Formular-Editor
// ---------------------------------------------------------------------------

interface EditQuestion { key: string; label: string; kind: (typeof KINDS)[number]; required: boolean; options: string }
interface FormValues {
  id: string; slug: string; title: string; intro: string | null; success_text: string | null; waitlist_only: boolean; is_active: boolean;
  booking_type_id: string | null; booking_host_id: string | null; questions: { key: string; label: string; kind: string; required: boolean; options?: string[] }[];
}

function newKey(existing: EditQuestion[]) {
  let i = existing.length + 1;
  while (existing.some((q) => q.key === `frage_${i}`)) i++;
  return `frage_${i}`;
}

export function LeadFormEditor({ form, bookingOptions }: { form?: FormValues; bookingOptions: { value: string; label: string }[] }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveLeadFormAction, initialState);
  const keep = useKeepForm(action, state);
  const err = useFieldError(state.fieldErrors);
  const [questions, setQuestions] = useState<EditQuestion[]>(() => (form?.questions ?? [
    { key: "ziel", label: "Was ist dein wichtigstes Ziel?", kind: "long_text", required: true },
  ]).map((q) => ({ key: q.key, label: q.label, kind: q.kind as EditQuestion["kind"], required: q.required, options: (q.options ?? []).join("\n") })));
  const update = (i: number, patch: Partial<EditQuestion>) => setQuestions((qs) => qs.map((q, j) => (j === i ? { ...q, ...patch } : q)));
  const move = (i: number, d: number) => setQuestions((qs) => {
    const next = [...qs]; const [q] = next.splice(i, 1); next.splice(i + d, 0, q); return next;
  });
  const payload = JSON.stringify(questions.map((q) => ({
    key: q.key, label: q.label, kind: q.kind, required: q.required,
    options: q.kind === "single_choice" || q.kind === "multi_choice" ? q.options.split("\n").map((o) => o.trim()).filter(Boolean) : undefined,
  })));
  const booking = form?.booking_type_id && form.booking_host_id ? `${form.booking_type_id}|${form.booking_host_id}` : "";
  return (
    <form {...keep} className="space-y-5">
      <FormError error={state.error} />
      <input type="hidden" name="id" value={form?.id ?? ""} />
      <input type="hidden" name="questions" value={payload} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("leads.forms.fields.title")} error={err("title")}>{(p) => <Input {...p} name="title" required maxLength={120} defaultValue={form?.title ?? ""} />}</Field>
        <Field label={t("leads.forms.fields.slug")} error={err("slug")} hint={t("errors.slugInvalid")}>{(p) => <Input {...p} name="slug" required maxLength={48} pattern="[a-z0-9\-]+" defaultValue={form?.slug ?? "bewerbung"} />}</Field>
      </div>
      <Field label={t("leads.forms.fields.intro")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="intro" rows={3} maxLength={4000} defaultValue={form?.intro ?? ""} />}</Field>
      <Field label={t("leads.forms.fields.successText")} hint={t("leads.forms.fields.successHint")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="successText" rows={2} maxLength={2000} defaultValue={form?.success_text ?? ""} />}</Field>
      <Field label={t("leads.forms.fields.booking")} hint={t("leads.forms.fields.bookingHint")}>{(p) => (
        <Select {...p} name="booking" defaultValue={booking}>
          <option value="">{t("leads.forms.fields.bookingNone")}</option>
          {bookingOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </Select>
      )}</Field>
      <Checkbox name="waitlistOnly" defaultChecked={form?.waitlist_only ?? false} label={t("leads.forms.fields.waitlistOnly")} />
      <Checkbox name="isActive" defaultChecked={form?.is_active ?? true} label={t("leads.forms.fields.isActive")} />

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">{t("leads.forms.questions")}</legend>
        <p className="text-xs text-fg-3">{t("leads.forms.questionsText")}</p>
        {err("questions") && <p role="alert" className="text-sm text-danger">{err("questions")}</p>}
        {questions.map((q, i) => (
          <div key={i} className="space-y-3 rounded-lg border border-line p-3">
            <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
              <Field label={`${t("leads.forms.question")} ${i + 1}`}>{(p) => <Input {...p} value={q.label} maxLength={300} required onChange={(e) => update(i, { label: e.target.value })} />}</Field>
              <Field label={t("leads.forms.kind")}>{(p) => (
                <Select {...p} value={q.kind} onChange={(e) => update(i, { kind: e.target.value as EditQuestion["kind"] })}>
                  {KINDS.map((k) => <option key={k} value={k}>{t(`leads.forms.kinds.${k}`)}</option>)}
                </Select>
              )}</Field>
            </div>
            {(q.kind === "single_choice" || q.kind === "multi_choice") && (
              <Field label={t("leads.forms.options")}>{(p) => <Textarea {...p} rows={3} value={q.options} onChange={(e) => update(i, { options: e.target.value })} />}</Field>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Checkbox checked={q.required} onChange={(e) => update(i, { required: e.target.checked })} label={t("leads.forms.required")} />
              <div className="flex gap-1">
                <Button variant="ghost" size="sm" aria-label={t("leads.forms.moveUp")} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="size-4" aria-hidden /></Button>
                <Button variant="ghost" size="sm" aria-label={t("leads.forms.moveDown")} disabled={i === questions.length - 1} onClick={() => move(i, 1)}><ArrowDown className="size-4" aria-hidden /></Button>
                <Button variant="ghost" size="sm" onClick={() => setQuestions((qs) => qs.filter((_, j) => j !== i))}>{t("leads.forms.remove")}</Button>
              </div>
            </div>
          </div>
        ))}
        <Button variant="secondary" size="sm" disabled={questions.length >= 30}
          onClick={() => setQuestions((qs) => [...qs, { key: newKey(qs), label: "", kind: "short_text", required: false, options: "" }])}>
          <Plus className="size-4" aria-hidden />{t("leads.forms.addQuestion")}
        </Button>
      </fieldset>
      <div className="flex items-center justify-end gap-3">
        <Saved state={state} />
        <Button type="submit" loading={pending}>{t("common.save")}</Button>
      </div>
    </form>
  );
}

export function DeleteLeadFormButton({ id }: { id: string }) {
  const { t } = useT();
  return <ConfirmButton label={t("leads.forms.deleteForm")} question={t("leads.forms.deleteConfirm")} confirmLabel={t("common.delete")} onConfirm={() => deleteLeadFormAction(id)} />;
}

export function CopyLinkButton({ url }: { url: string }) {
  const { t } = useT();
  const [copied, setCopied] = useState(false);
  return (
    <Button variant="ghost" size="sm" onClick={async () => { await navigator.clipboard?.writeText(url).catch(() => undefined); setCopied(true); }}>
      <Copy className="size-4" aria-hidden />{copied ? t("leads.forms.copied") : t("leads.forms.copy")}
    </Button>
  );
}

// ---------------------------------------------------------------------------
// Empfehlungscodes und Vorlagen
// ---------------------------------------------------------------------------

export function ReferralCodeForm({ clients }: { clients: Option[] }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveReferralCodeAction, initialState);
  const keep = useKeepForm(action, state);
  const err = useFieldError(state.fieldErrors);
  return (
    <form {...keep} className="space-y-4">
      <FormError error={state.error} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={t("leads.referrals.code")} hint={t("leads.referrals.codeHint")} error={err("code")}>{(p) => <Input {...p} name="code" required maxLength={24} pattern="[A-Za-z0-9\-]{3,24}" className="uppercase" />}</Field>
        <Field label={t("leads.referrals.label")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="label" maxLength={80} />}</Field>
        <Field label={t("leads.referrals.client")}>{(p) => (
          <Select {...p} name="clientId" defaultValue="">
            <option value="">{t("leads.referrals.clientNone")}</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        )}</Field>
      </div>
      <div className="flex justify-end"><Button type="submit" loading={pending}>{t("leads.referrals.add")}</Button></div>
    </form>
  );
}

export function ToggleReferralButton({ id, active }: { id: string; active: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const [busy, start] = useTransition();
  return (
    <Button variant="ghost" size="sm" loading={busy} onClick={() => start(async () => { const r = await toggleReferralCodeAction(id, !active); if (r.ok) router.refresh(); })}>
      {active ? t("leads.referrals.deactivate") : t("leads.referrals.activate")}
    </Button>
  );
}

export function EmailTemplateForm({ template }: { template?: { id: string; name: string; subject: string; body: string } }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveEmailTemplateAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="space-y-4">
      <FormError error={state.error} />
      <input type="hidden" name="id" value={template?.id ?? ""} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("leads.templates.name")}>{(p) => <Input {...p} name="name" required maxLength={80} defaultValue={template?.name} />}</Field>
        <Field label={t("leads.templates.subject")}>{(p) => <Input {...p} name="subject" required maxLength={200} defaultValue={template?.subject} />}</Field>
      </div>
      <Field label={t("leads.templates.body")}>{(p) => <Textarea {...p} name="body" rows={6} required maxLength={8000} defaultValue={template?.body} />}</Field>
      <div className="flex items-center justify-end gap-3">
        <Saved state={state} />
        {template && <DeleteTemplateButton id={template.id} />}
        <Button type="submit" loading={pending}>{template ? t("common.save") : t("leads.templates.add")}</Button>
      </div>
    </form>
  );
}

function DeleteTemplateButton({ id }: { id: string }) {
  const { t } = useT();
  const router = useRouter();
  return <ConfirmButton label={t("common.delete")} question={t("common.confirm")} confirmLabel={t("common.delete")}
    onConfirm={async () => { const r = await deleteEmailTemplateAction(id); if (r.ok) router.refresh(); }} />;
}
