"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { Badge } from "@/components/ui/feedback";
import { initialState } from "@/lib/action-state";
import { createGroupAction, deleteSnippetAction, saveMessagingSettingsAction, saveSnippetAction } from "@/server/messaging-actions";

export function GroupForm({ candidates }: { candidates: { clients: { id: string; name: string }[]; staff: { id: string; name: string }[] } }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(createGroupAction, initialState);
  return (
    <form action={action} className="space-y-5">
      <FormError error={state.error} />
      <Field label={t("messages.group.name")}>{(p) => <Input {...p} name="title" maxLength={120} required />}</Field>
      <Field label={t("messages.group.kind")}>{(p) => (
        <Select {...p} name="kind" defaultValue="group">
          <option value="group">{t("messages.group.kindGroup")}</option>
          <option value="announcement">{t("messages.group.kindAnnouncement")}</option>
        </Select>
      )}</Field>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{t("messages.group.clients")}</legend>
        <p className="text-xs text-fg-3">{t("messages.group.clientsHint")}</p>
        {candidates.clients.length === 0 ? <p className="text-sm text-fg-2">{t("messages.group.noClients")}</p> : (
          <div className="grid max-h-72 gap-1 overflow-y-auto rounded-lg border border-line p-2 sm:grid-cols-2">
            {candidates.clients.map((c) => <Checkbox key={c.id} name="clients" value={c.id} label={c.name} />)}
          </div>
        )}
      </fieldset>
      {candidates.staff.length > 0 && (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">{t("messages.group.staff")}</legend>
          <div className="grid gap-1 rounded-lg border border-line p-2 sm:grid-cols-2">
            {candidates.staff.map((s) => <Checkbox key={s.id} name="staff" value={s.id} label={s.name} />)}
          </div>
        </fieldset>
      )}
      <div className="flex justify-end"><Button type="submit" loading={pending}>{t("messages.group.create")}</Button></div>
    </form>
  );
}

type Hours = Record<string, { from: string; to: string }[]>;

export function MessagingSettingsForm({ settings, editable }: {
  settings: { business_hours: Hours; away_mode: string; away_text: string | null; welcome_enabled: boolean; welcome_text: string | null } | null;
  editable: boolean;
}) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveMessagingSettingsAction, initialState);
  const hours = settings?.business_hours ?? {};
  const fe = state.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-6">
      <FormError error={state.error} />
      {state.ok && state.message && <p role="status" className="text-sm text-success">{t(state.message as MessageKey)}</p>}
      <fieldset disabled={!editable} className="space-y-6">
        <section className="space-y-2">
          <h3 className="text-sm font-medium">{t("messages.settings.hours")}</h3>
          <p className="text-xs text-fg-3">{t("messages.settings.hoursText")}</p>
          <div className="space-y-2">
            {[0, 1, 2, 3, 4, 5, 6].map((d) => {
              const slot = hours[String(d)]?.[0];
              return (
                <div key={d} className="flex flex-wrap items-center gap-3">
                  <div className="w-40"><Checkbox name={`day${d}`} defaultChecked={Boolean(slot)} label={t(`messages.days.d${d}` as MessageKey)} /></div>
                  <label className="sr-only" htmlFor={`from${d}`}>{t(`messages.days.d${d}` as MessageKey)} {t("messages.settings.from")}</label>
                  <Input id={`from${d}`} type="time" name={`from${d}`} defaultValue={slot?.from ?? "09:00"} className="w-32" />
                  <span className="text-sm text-fg-3">{t("messages.settings.to")}</span>
                  <label className="sr-only" htmlFor={`to${d}`}>{t(`messages.days.d${d}` as MessageKey)} {t("messages.settings.to")}</label>
                  <Input id={`to${d}`} type="time" name={`to${d}`} defaultValue={slot?.to ?? "17:00"} className="w-32" />
                  {fe[`day${d}`] && <span role="alert" className="text-xs text-danger">{t(fe[`day${d}`] as MessageKey)}</span>}
                </div>
              );
            })}
          </div>
        </section>
        <Field label={t("messages.settings.awayMode")}>{(p) => (
          <Select {...p} name="awayMode" defaultValue={settings?.away_mode ?? "off"}>
            {(["off", "outside_hours", "always"] as const).map((m) => <option key={m} value={m}>{t(`messages.settings.awayModes.${m}`)}</option>)}
          </Select>
        )}</Field>
        <Field label={t("messages.settings.awayText")} hint={t("messages.settings.awayHint")} error={fe.awayText ? t(fe.awayText as MessageKey) : undefined}>
          {(p) => <Textarea {...p} name="awayText" rows={3} maxLength={1000} defaultValue={settings?.away_text ?? ""} />}
        </Field>
        <section className="space-y-3">
          <h3 className="text-sm font-medium">{t("messages.settings.welcome")}</h3>
          <Checkbox name="welcomeEnabled" defaultChecked={settings?.welcome_enabled ?? false} label={t("messages.settings.welcomeEnabled")} />
          <Field label={t("messages.settings.welcomeText")} error={fe.welcomeText ? t(fe.welcomeText as MessageKey) : undefined}>
            {(p) => <Textarea {...p} name="welcomeText" rows={3} maxLength={2000} defaultValue={settings?.welcome_text ?? ""} />}
          </Field>
        </section>
      </fieldset>
      {editable ? <div className="flex justify-end"><Button type="submit" loading={pending}>{t("messages.settings.save")}</Button></div>
        : <p className="text-sm text-fg-2">{t("messages.settings.readOnlyNote")}</p>}
    </form>
  );
}

export function SnippetForm({ canShare }: { canShare: boolean }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveSnippetAction, initialState);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok) ref.current?.reset(); }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-3">
      <input type="hidden" name="id" value="" />
      <FormError error={state.error} />
      {state.ok && state.message && <p role="status" className="text-sm text-success">{t(state.message as MessageKey)}</p>}
      <Field label={t("messages.snippets.name")}>{(p) => <Input {...p} name="title" maxLength={80} required />}</Field>
      <Field label={t("messages.snippets.body")}>{(p) => <Textarea {...p} name="body" rows={3} maxLength={4000} required />}</Field>
      {canShare && <Checkbox name="shared" label={t("messages.snippets.shared")} />}
      <div className="flex justify-end"><Button type="submit" variant="secondary" loading={pending}>{t("messages.snippets.add")}</Button></div>
    </form>
  );
}

export function SnippetItem({ snippet, editable }: { snippet: { id: string; title: string; body: string; shared: boolean }; editable: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <li className="flex items-start gap-3 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 text-sm font-medium">{snippet.title}{snippet.shared && <Badge tone="gold">{t("messages.snippets.sharedBadge")}</Badge>}</p>
        <p className="mt-0.5 line-clamp-3 whitespace-pre-wrap text-sm text-fg-2">{snippet.body}</p>
        {error && <p role="alert" className="text-xs text-danger">{t(error as MessageKey)}</p>}
      </div>
      {editable && (
        <Button variant="ghost" size="sm" loading={busy} onClick={() => start(async () => {
          const res = await deleteSnippetAction(snippet.id);
          if (!res.ok) setError(res.error); else router.refresh();
        })}>{t("messages.delete")}</Button>
      )}
    </li>
  );
}
