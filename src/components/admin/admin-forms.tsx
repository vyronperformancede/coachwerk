"use client";

import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState, useState } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Alert } from "@/components/ui/feedback";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState, type ActionState } from "@/lib/action-state";
import {
  adminDeleteAccountAction,
  saveFeatureFlagAction, saveOverridesAction, saveSystemNoticeAction, setOrganizationStatusAction, setUserLockAction, updateContactRequestAction, updatePrivacyRequestAction,
} from "@/server/admin-actions";

const FEATURE_KEYS = ["nutrition", "templates", "automations", "reports", "calendar", "crm", "analytics", "team", "branding", "finance", "payments", "custom_automations", "integrations", "lab_values", "cycle_tracking"] as const;

function Result({ state }: { state: ActionState }) {
  const { t } = useT();
  return (
    <>
      <FormError error={state.error} />
      {state.ok && state.message && <Alert tone="success">{t(state.message as MessageKey)}</Alert>}
    </>
  );
}

/** Sperren/Entsperren mit Pflichtbegründung (Organisation oder Benutzer). */
function ReasonToggle({ label, reasonLabel, hidden, action, variant }: {
  label: string; reasonLabel: string; hidden: Record<string, string>;
  action: (prev: ActionState, form: FormData) => Promise<ActionState>; variant: "danger" | "secondary";
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(action, initialState);
  if (!open && !state.ok) return <Button type="button" variant={variant} size="sm" onClick={() => setOpen(true)}>{label}</Button>;
  if (state.ok) return <Result state={state} />;
  return (
    <form action={formAction} className="w-full space-y-2" aria-label={label}>
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <Result state={state} />
      <Field label={reasonLabel}>{(p) => <Input {...p} name="reason" required minLength={5} maxLength={500} autoFocus />}</Field>
      <div className="flex gap-2">
        <Button type="submit" variant={variant} size="sm" disabled={pending}>{label}</Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>✕</Button>
      </div>
    </form>
  );
}

export function OrgStatusForm({ orgId, status }: { orgId: string; status: string }) {
  const { t } = useT();
  const suspend = status === "active";
  return (
    <ReasonToggle label={suspend ? t("admin.orgs.suspend") : t("admin.orgs.activate")} reasonLabel={t("admin.orgs.reason")}
      hidden={{ org: orgId, status: suspend ? "suspended" : "active" }} action={setOrganizationStatusAction} variant={suspend ? "danger" : "secondary"} />
  );
}

export function UserLockForm({ userId, locked }: { userId: string; locked: boolean }) {
  const { t } = useT();
  return (
    <ReasonToggle label={locked ? t("admin.users.unlock") : t("admin.users.lock")} reasonLabel={t("admin.users.reason")}
      hidden={{ user: userId, locked: locked ? "0" : "1" }} action={setUserLockAction} variant={locked ? "secondary" : "danger"} />
  );
}

export interface OverrideValues {
  max_active_clients: number | null; max_staff: number | null; storage_mb: number | null;
  video_storage_mb?: number | null; ai_requests_month?: number | null; api_requests_day?: number | null; extra_features: string[]; note: string | null }

export function OverridesForm({ orgId, values }: { orgId: string; values: OverrideValues | null }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveOverridesAction, initialState);
  const keep = useKeepForm(action, state);
  const num = (v: number | null | undefined) => (v == null ? "" : String(v));
  return (
    <form {...keep} className="space-y-3" aria-label={t("admin.orgs.overrides")}>
      <input type="hidden" name="org" value={orgId} />
      <Result state={state} />
      <p className="text-xs text-fg-3">{t("admin.orgs.overridesHint")}</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={t("admin.fields.maxClients")}>{(p) => <Input {...p} name="max_active_clients" type="number" min={0} defaultValue={num(values?.max_active_clients)} />}</Field>
        <Field label={t("admin.fields.maxStaff")}>{(p) => <Input {...p} name="max_staff" type="number" min={1} defaultValue={num(values?.max_staff)} />}</Field>
        <Field label={t("admin.fields.storage")}>{(p) => <Input {...p} name="storage_mb" type="number" min={0} defaultValue={num(values?.storage_mb)} />}</Field>
        <Field label={t("planExtras.fields.videoStorage")}>{(p) => <Input {...p} name="video_storage_mb" type="number" min={0} defaultValue={num(values?.video_storage_mb)} />}</Field>
        <Field label={t("planExtras.fields.aiRequests")}>{(p) => <Input {...p} name="ai_requests_month" type="number" min={0} defaultValue={num(values?.ai_requests_month)} />}</Field>
        <Field label={t("planExtras.fields.apiRequests")}>{(p) => <Input {...p} name="api_requests_day" type="number" min={0} defaultValue={num(values?.api_requests_day)} />}</Field>
      </div>
      <fieldset>
        <legend className="text-sm font-medium text-fg">{t("admin.orgs.extraFeatures")}</legend>
        <div className="grid sm:grid-cols-2">
          {FEATURE_KEYS.map((f) => <Checkbox key={f} name="extra_features" value={f} defaultChecked={values?.extra_features.includes(f)} label={t(`billing.features.${f}` as MessageKey)} />)}
        </div>
      </fieldset>
      <Field label={t("admin.orgs.note")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="note" maxLength={500} defaultValue={values?.note ?? ""} />}</Field>
      <Button type="submit" size="sm" disabled={pending}>{t("common.save")}</Button>
    </form>
  );
}

export interface NoticeValues { maintenance: boolean; maintenanceMessage: string; announcement: boolean; announcementMessage: string; tone: string; promotionCodes: boolean }

export function SystemNoticeForm({ values }: { values: NoticeValues }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveSystemNoticeAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="space-y-3" aria-label={t("admin.system.noticeTitle")}>
      <Result state={state} />
      <Checkbox name="maintenance" defaultChecked={values.maintenance} label={t("admin.system.maintenance")} />
      <p className="-mt-2 text-xs text-fg-3">{t("admin.system.maintenanceHint")}</p>
      <Field label={t("admin.system.maintenanceMessage")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="maintenanceMessage" rows={2} maxLength={500} defaultValue={values.maintenanceMessage} />}</Field>
      <Checkbox name="announcement" defaultChecked={values.announcement} label={t("admin.system.announcement")} />
      <Field label={t("admin.system.announcementMessage")}>{(p) => <Textarea {...p} name="announcementMessage" rows={2} maxLength={500} defaultValue={values.announcementMessage} />}</Field>
      <Field label={t("admin.system.tone")}>{(p) => (
        <Select {...p} name="tone" defaultValue={values.tone}>
          {(["info", "warning", "success"] as const).map((x) => <option key={x} value={x}>{t(`admin.system.tones.${x}`)}</option>)}
        </Select>
      )}</Field>
      <Checkbox name="promotionCodes" defaultChecked={values.promotionCodes} label={t("admin.system.promotionCodes")} />
      <p className="-mt-2 text-xs text-fg-3">{t("admin.system.promotionCodesHint")}</p>
      <Button type="submit" size="sm" disabled={pending}>{t("common.save")}</Button>
    </form>
  );
}

export function FeatureFlagForm({ flag }: { flag?: { key: string; description: string; enabled: boolean } }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveFeatureFlagAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="grid items-end gap-3 sm:grid-cols-[1fr_2fr_auto_auto]" aria-label={flag?.key ?? t("admin.flags.add")}>
      <div className="sm:col-span-4"><Result state={state} /></div>
      {flag ? (
        <><input type="hidden" name="key" value={flag.key} /><p className="font-mono text-sm text-fg sm:pb-3">{flag.key}</p></>
      ) : (
        <Field label={t("admin.flags.key")}>{(p) => <Input {...p} name="key" required pattern="[a-z0-9_.]{2,60}" />}</Field>
      )}
      <Field label={t("admin.flags.description")}>{(p) => <Input {...p} name="description" maxLength={300} defaultValue={flag?.description ?? ""} />}</Field>
      <Checkbox name="enabled" defaultChecked={flag?.enabled} label={t("admin.flags.enabled")} />
      <Button type="submit" size="sm" variant={flag ? "secondary" : "primary"} disabled={pending}>{flag ? t("common.save") : t("admin.flags.add")}</Button>
    </form>
  );
}

export function PrivacyStatusForm({ id, status }: { id: string; status: string }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(updatePrivacyRequestAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <Select name="status" defaultValue={status} aria-label={t("admin.privacy.status")} className="w-44">
        {(["open", "in_progress", "completed", "rejected"] as const).map((s) => <option key={s} value={s}>{t(`admin.privacy.statuses.${s}`)}</option>)}
      </Select>
      <Button type="submit" size="sm" variant="secondary" disabled={pending}>{t("common.save")}</Button>
      <Result state={state} />
    </form>
  );
}

export function AdminDeleteAccountButton({ id }: { id: string }) {
  const { t } = useT();
  const [state, setState] = useState<ActionState>(initialState);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ConfirmButton variant="danger" label={t("admin.privacy.deleteNow")} question={t("admin.privacy.deleteNowConfirm")} confirmLabel={t("admin.privacy.deleteNow")}
        onConfirm={async () => setState(await adminDeleteAccountAction(id))} />
      <Result state={state} />
    </div>
  );
}

export function ContactStatusForm({ id, status }: { id: string; status: string }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(updateContactRequestAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <Select name="status" defaultValue={status} aria-label={t("admin.contact.status")} className="w-44">
        {(["new", "in_progress", "done", "spam"] as const).map((s) => <option key={s} value={s}>{t(`admin.contact.statuses.${s}`)}</option>)}
      </Select>
      <Button type="submit" size="sm" variant="secondary" disabled={pending}>{t("common.save")}</Button>
      <Result state={state} />
    </form>
  );
}
