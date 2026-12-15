"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState, type ActionState } from "@/lib/action-state";
import {
  addExceptionAction, archiveAppointmentTypeAction, createAppointmentAction, deleteExceptionAction,
  saveAppointmentTypeAction, saveAvailabilityAction, setAppointmentStatusAction, updateAppointmentAction,
} from "@/server/calendar-actions";

const KINDS = ["coaching_call", "training", "checkin", "consultation", "custom"] as const;
const LOCATIONS = ["video", "in_person", "phone"] as const;

interface TypeOption { id: string; name: string; kind: string; duration_min: number; location: string; location_detail: string | null }

export function AppointmentForm({ types, hosts, clients, me, canChooseHost, defaultStart, defaultClientId, lead }: {
  types: TypeOption[]; hosts: { id: string; name: string }[]; clients: { id: string; name: string }[]; me: string; canChooseHost: boolean;
  defaultStart: string; defaultClientId?: string; lead?: { id: string; name: string };
}) {
  const { t } = useT();
  const [state, action, pending] = useActionState(createAppointmentAction, initialState);
  const [typeId, setTypeId] = useState("");
  const [repeat, setRepeat] = useState("none");
  const type = types.find((x) => x.id === typeId);
  const fe = state.fieldErrors ?? {};
  const err = (k: string) => (fe[k] ? t(fe[k] as MessageKey) : undefined);
  return (
    <form action={action} className="space-y-4">
      <FormError error={state.error} />
      {lead && <><input type="hidden" name="leadId" value={lead.id} /><p className="text-sm text-fg-2">{t("calendar.fields.lead", { name: lead.name })}</p></>}
      <Field label={t("calendar.fields.type")}>{(p) => (
        <Select {...p} name="typeId" value={typeId} onChange={(e) => setTypeId(e.target.value)}>
          <option value="">{t("calendar.fields.typeNone")}</option>
          {types.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </Select>
      )}</Field>
      {/* Schlüssel erzwingt neue Standardwerte beim Wechsel des Termintyps */}
      <div key={typeId} className="space-y-4">
        <Field label={t("calendar.fields.title")} error={err("title")}>{(p) => <Input {...p} name="title" maxLength={120} required defaultValue={type?.name ?? (lead ? `${t("calendar.kinds.consultation")} – ${lead.name}` : "")} />}</Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("calendar.fields.kind")}>{(p) => (
            <Select {...p} name="kind" defaultValue={type?.kind ?? (lead ? "consultation" : "coaching_call")}>
              {KINDS.map((k) => <option key={k} value={k}>{t(`calendar.kinds.${k}`)}</option>)}
            </Select>
          )}</Field>
          <Field label={t("calendar.fields.client")}>{(p) => (
            <Select {...p} name="clientId" defaultValue={defaultClientId ?? ""}>
              <option value="">{t("calendar.fields.clientNone")}</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          )}</Field>
          <Field label={t("calendar.fields.start")} error={err("start")}>{(p) => <Input {...p} type="datetime-local" name="start" required defaultValue={defaultStart} />}</Field>
          <Field label={t("calendar.fields.duration")} error={err("duration")}>{(p) => <Input {...p} type="number" name="duration" min={5} max={720} step={5} required defaultValue={type?.duration_min ?? 60} />}</Field>
          {canChooseHost && (
            <Field label={t("calendar.fields.host")}>{(p) => (
              <Select {...p} name="hostId" defaultValue={me}>
                {hosts.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
              </Select>
            )}</Field>
          )}
          <Field label={t("calendar.fields.location")}>{(p) => (
            <Select {...p} name="location" defaultValue={type?.location ?? "video"}>
              {LOCATIONS.map((l) => <option key={l} value={l}>{t(`calendar.locations.${l}`)}</option>)}
            </Select>
          )}</Field>
        </div>
        <Field label={t("calendar.fields.locationDetail")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="locationDetail" maxLength={300} defaultValue={type?.location_detail ?? ""} />}</Field>
        <Field label={t("calendar.fields.meetingUrl")} hint={t("calendar.fields.meetingUrlHint")} error={err("meetingUrl")} optionalLabel={t("common.optional")}>
          {(p) => <Input {...p} type="url" name="meetingUrl" maxLength={500} placeholder="https://" pattern="https://.*" />}
        </Field>
        <Field label={t("calendar.fields.description")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="description" rows={3} maxLength={2000} />}</Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("calendar.fields.repeat")}>{(p) => (
          <Select {...p} name="repeat" value={repeat} onChange={(e) => setRepeat(e.target.value)}>
            <option value="none">{t("calendar.fields.repeatNone")}</option>
            <option value="weekly">{t("calendar.fields.repeatWeekly")}</option>
            <option value="biweekly">{t("calendar.fields.repeatBiweekly")}</option>
          </Select>
        )}</Field>
        {repeat !== "none" && <Field label={t("calendar.fields.count")}>{(p) => <Input {...p} type="number" name="count" min={2} max={52} defaultValue={4} />}</Field>}
      </div>
      <div className="flex justify-end"><Button type="submit" loading={pending}>{t("calendar.fields.create")}</Button></div>
    </form>
  );
}

export function AppointmentTypeForm({ paymentsReady = false, currency = "EUR" }: { paymentsReady?: boolean; currency?: string }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveAppointmentTypeAction, initialState);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok) ref.current?.reset(); }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-4">
      <input type="hidden" name="id" value="" />
      <FormError error={state.error} />
      {state.ok && state.message && <p role="status" className="text-sm text-success">{t(state.message as MessageKey)}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("calendar.types.name")}>{(p) => <Input {...p} name="name" maxLength={80} required />}</Field>
        <Field label={t("calendar.fields.kind")}>{(p) => (
          <Select {...p} name="kind" defaultValue="coaching_call">{KINDS.map((k) => <option key={k} value={k}>{t(`calendar.kinds.${k}`)}</option>)}</Select>
        )}</Field>
        <Field label={t("calendar.types.duration")}>{(p) => <Input {...p} type="number" name="duration" min={5} max={480} step={5} defaultValue={30} required />}</Field>
        <Field label={t("calendar.types.buffer")}>{(p) => <Input {...p} type="number" name="buffer" min={0} max={120} step={5} defaultValue={0} />}</Field>
        <Field label={t("calendar.fields.location")}>{(p) => (
          <Select {...p} name="location" defaultValue="video">{LOCATIONS.map((l) => <option key={l} value={l}>{t(`calendar.locations.${l}`)}</option>)}</Select>
        )}</Field>
        <Field label={t("calendar.fields.locationDetail")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="locationDetail" maxLength={300} />}</Field>
        <Field label={t("calendar.types.minNotice")}>{(p) => <Input {...p} type="number" name="minNotice" min={0} max={720} defaultValue={24} />}</Field>
        <Field label={t("calendar.types.cancelNotice")}>{(p) => <Input {...p} type="number" name="cancelNotice" min={0} max={720} defaultValue={24} />}</Field>
        <Field label={t("calendar.types.maxDays")}>{(p) => <Input {...p} type="number" name="maxDays" min={1} max={365} defaultValue={60} />}</Field>
        <Field label={t("bizTools.paidAppointments.price", { currency })} optionalLabel={t("common.optional")} hint={t("bizTools.paidAppointments.priceHint")}
          error={state.fieldErrors?.price ? t(state.fieldErrors.price as MessageKey) : undefined}>
          {(p) => <Input {...p} name="price" inputMode="decimal" maxLength={20} placeholder="0,00" />}
        </Field>
      </div>
      {!paymentsReady && <p className="text-xs text-fg-3">{t("bizTools.paidAppointments.notReadyHint")}</p>}
      <Field label={t("calendar.types.description")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="description" rows={2} maxLength={1000} />}</Field>
      <Checkbox name="clientBookable" defaultChecked label={t("calendar.types.clientBookable")} />
      <div className="flex justify-end"><Button type="submit" variant="secondary" loading={pending}>{t("calendar.types.add")}</Button></div>
    </form>
  );
}

export function ArchiveTypeButton({ id }: { id: string }) {
  const { t } = useT();
  const router = useRouter();
  const [busy, start] = useTransition();
  return (
    <Button variant="ghost" size="sm" loading={busy} onClick={() => start(async () => { const r = await archiveAppointmentTypeAction(id); if (r.ok) router.refresh(); })}>
      {t("calendar.types.archive")}
    </Button>
  );
}

type Rule = { weekday: number; start_time: string; end_time: string };

export function AvailabilityForm({ rules }: { rules: Rule[] }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveAvailabilityAction, initialState);
  const fe = state.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-3">
      <FormError error={state.error} />
      {state.ok && state.message && <p role="status" className="text-sm text-success">{t(state.message as MessageKey)}</p>}
      {[0, 1, 2, 3, 4, 5, 6].map((d) => {
        const own = rules.filter((r) => r.weekday === d);
        const s1 = own[0];
        const s2 = own[1];
        const label = t(`messages.days.d${d}` as MessageKey);
        return (
          <fieldset key={d} className="flex flex-wrap items-center gap-2 border-b border-line pb-3 last:border-0">
            <legend className="sr-only">{label}</legend>
            <div className="w-36"><Checkbox name={`day${d}`} defaultChecked={own.length > 0} label={label} /></div>
            <TimeRange d={d} slot={1} from={s1?.start_time.slice(0, 5) ?? "09:00"} to={s1?.end_time.slice(0, 5) ?? "17:00"} label={label} />
            <span className="text-xs text-fg-3" aria-hidden>+</span>
            <TimeRange d={d} slot={2} from={s2?.start_time.slice(0, 5) ?? ""} to={s2?.end_time.slice(0, 5) ?? ""} label={`${label} – ${t("calendar.availability.secondSlot")}`} />
            {fe[`day${d}`] && <span role="alert" className="w-full text-xs text-danger">{t(fe[`day${d}`] as MessageKey)}</span>}
          </fieldset>
        );
      })}
      <div className="flex justify-end"><Button type="submit" loading={pending}>{t("calendar.availability.save")}</Button></div>
    </form>
  );
}

function TimeRange({ d, slot, from, to, label }: { d: number; slot: number; from: string; to: string; label: string }) {
  const { t } = useT();
  return (
    <span className="flex items-center gap-1.5">
      <label className="sr-only" htmlFor={`from${d}_${slot}`}>{label} {t("calendar.availability.from")}</label>
      <Input id={`from${d}_${slot}`} type="time" name={`from${d}_${slot}`} defaultValue={from} className="w-28" />
      <span className="text-xs text-fg-3">–</span>
      <label className="sr-only" htmlFor={`to${d}_${slot}`}>{label} {t("calendar.availability.to")}</label>
      <Input id={`to${d}_${slot}`} type="time" name={`to${d}_${slot}`} defaultValue={to} className="w-28" />
    </span>
  );
}

export function ExceptionForm() {
  const { t } = useT();
  const [state, action, pending] = useActionState(addExceptionAction, initialState);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok) ref.current?.reset(); }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-3">
      <FormError error={state.error} />
      {state.ok && state.message && <p role="status" className="text-sm text-success">{t(state.message as MessageKey)}</p>}
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={t("calendar.availability.from")}>{(p) => <Input {...p} type="datetime-local" name="from" required />}</Field>
        <Field label={t("calendar.availability.to")}>{(p) => <Input {...p} type="datetime-local" name="to" required />}</Field>
        <Field label={t("calendar.availability.note")}>{(p) => <Input {...p} name="note" maxLength={200} />}</Field>
      </div>
      <div className="flex justify-end"><Button type="submit" variant="secondary" loading={pending}>{t("calendar.availability.addException")}</Button></div>
    </form>
  );
}

export function RemoveExceptionButton({ id }: { id: string }) {
  const { t } = useT();
  const router = useRouter();
  const [busy, start] = useTransition();
  return (
    <Button variant="ghost" size="sm" loading={busy} onClick={() => start(async () => { const r = await deleteExceptionAction(id); if (r.ok) router.refresh(); })}>
      {t("calendar.availability.remove")}
    </Button>
  );
}

export function AppointmentStatusControls({ id, status, inSeries, isPast }: { id: string; status: string; inSeries: boolean; isPast: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState<string>();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState("");
  const run = (s: "scheduled" | "cancelled" | "completed" | "no_show", scope: "single" | "series" = "single") => start(async () => {
    setError(undefined);
    const r = await setAppointmentStatusAction(id, s, scope, reason);
    if (!r.ok) setError(r.error); else { setCancelOpen(false); router.refresh(); }
  });
  return (
    <div className="space-y-3">
      {error && <p role="alert" className="text-sm text-danger">{t(error as MessageKey)}</p>}
      <div className="flex flex-wrap gap-2">
        {status === "scheduled" && isPast && <Button variant="secondary" size="sm" loading={busy} onClick={() => run("completed")}>{t("calendar.detail.markCompleted")}</Button>}
        {status === "scheduled" && isPast && <Button variant="ghost" size="sm" loading={busy} onClick={() => run("no_show")}>{t("calendar.detail.markNoShow")}</Button>}
        {status === "scheduled" && !cancelOpen && <Button variant="secondary" size="sm" onClick={() => setCancelOpen(true)}>{t("calendar.detail.cancel")}</Button>}
        {status !== "scheduled" && <Button variant="ghost" size="sm" loading={busy} onClick={() => run("scheduled")}>{t("calendar.detail.reopen")}</Button>}
      </div>
      {cancelOpen && (
        <div className="space-y-2 rounded-lg border border-line p-3">
          <label htmlFor={`reason-${id}`} className="block text-sm font-medium">{t("calendar.detail.reason")}</label>
          <Input id={`reason-${id}`} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setCancelOpen(false)}>{t("common.cancel")}</Button>
            {inSeries && <Button variant="secondary" size="sm" loading={busy} onClick={() => run("cancelled", "series")}>{t("calendar.detail.cancelSeries")}</Button>}
            <Button variant="danger" size="sm" loading={busy} onClick={() => run("cancelled")}>{t("calendar.detail.confirmCancel")}</Button>
          </div>
        </div>
      )}
    </div>
  );
}

export interface EditableAppointment {
  id: string; title: string; kind: string; start: string; duration: number; location: string;
  locationDetail: string; meetingUrl: string; description: string; hasClient: boolean;
}

export function AppointmentEditForm({ appt }: { appt: EditableAppointment }) {
  const { t } = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(async (prev: ActionState, form: FormData) => {
    const r = await updateAppointmentAction(prev, form);
    if (r.ok) { setOpen(false); router.refresh(); }
    return r;
  }, initialState);
  const fe = state.fieldErrors ?? {};
  const err = (k: string) => (fe[k] ? t(fe[k] as MessageKey) : undefined);
  if (!open) {
    return (
      <div className="space-y-2">
        {state.ok && state.message && <p role="status" className="text-sm text-success">{t(state.message as MessageKey)}</p>}
        <Button variant="secondary" size="sm" data-testid="appointment-edit" onClick={() => setOpen(true)}>{t("calendar.detail.edit")}</Button>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4 rounded-lg border border-line p-3" data-testid="appointment-edit-form">
      <h2 className="text-base font-semibold">{t("calendar.detail.editTitle")}</h2>
      {appt.hasClient && <p className="text-sm text-fg-2">{t("calendar.detail.editHint")}</p>}
      <FormError error={state.error} />
      <input type="hidden" name="id" value={appt.id} />
      <Field label={t("calendar.fields.title")} error={err("title")}>{(p) => <Input {...p} name="title" maxLength={120} required defaultValue={appt.title} />}</Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("calendar.fields.start")} error={err("start")}>{(p) => <Input {...p} type="datetime-local" name="start" required defaultValue={appt.start} />}</Field>
        <Field label={t("calendar.fields.duration")} error={err("duration")}>{(p) => <Input {...p} type="number" name="duration" min={5} max={720} step={5} required defaultValue={appt.duration} />}</Field>
        <Field label={t("calendar.fields.kind")}>{(p) => (
          <Select {...p} name="kind" defaultValue={appt.kind}>
            {KINDS.map((k) => <option key={k} value={k}>{t(`calendar.kinds.${k}`)}</option>)}
          </Select>
        )}</Field>
        <Field label={t("calendar.fields.location")}>{(p) => (
          <Select {...p} name="location" defaultValue={appt.location}>
            {LOCATIONS.map((l) => <option key={l} value={l}>{t(`calendar.locations.${l}`)}</option>)}
          </Select>
        )}</Field>
      </div>
      <Field label={t("calendar.fields.locationDetail")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="locationDetail" maxLength={300} defaultValue={appt.locationDetail} />}</Field>
      <Field label={t("calendar.fields.meetingUrl")} hint={t("calendar.fields.meetingUrlHint")} error={err("meetingUrl")} optionalLabel={t("common.optional")}>
        {(p) => <Input {...p} type="url" name="meetingUrl" maxLength={500} placeholder="https://" pattern="https://.*" defaultValue={appt.meetingUrl} />}
      </Field>
      <Field label={t("calendar.fields.description")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="description" rows={3} maxLength={2000} defaultValue={appt.description} />}</Field>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
        <Button type="submit" size="sm" loading={pending}>{t("calendar.detail.save")}</Button>
      </div>
    </form>
  );
}
