"use client";

import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormError, useFieldError } from "@/components/ui/form-message";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { initialState } from "@/lib/action-state";
import { CONTRACT_PLACEHOLDERS, termEnd } from "@/lib/contracts";
import {
  acceptContractAction, archivePackageAction, archiveTemplateAction, cancelContractAction, createContractAction, deleteContractAction,
  endContractAction, renewContractAction, saveLeadOfferAction, savePackageAction, saveTemplateAction, sendContractAction,
  updateContractDraftAction, withdrawContractAction,
} from "@/server/contract-actions";

const BILLING = ["monthly", "quarterly", "yearly", "one_time"] as const;
type Billing = (typeof BILLING)[number];

const euros = (cents: number | null | undefined) => (cents == null ? "" : (cents / 100).toFixed(2).replace(".", ","));

function Saved({ state }: { state: { ok?: boolean; message?: string } }) {
  const { t } = useT();
  return state.ok && state.message ? <p role="status" className="text-sm text-success">{t(state.message as MessageKey)}</p> : null;
}

function ErrorText({ error }: { error?: string }) {
  const { t } = useT();
  return error ? <p role="alert" className="text-sm text-danger">{t(error as MessageKey)}</p> : null;
}

// ---------------------------------------------------------------------------
// Pakete
// ---------------------------------------------------------------------------

export interface PackageValues {
  id: string; name: string; description: string | null; billing: Billing; price_cents: number | null; currency: string; duration_months: number | null;
  min_term_months: number; notice_days: number; trial_days: number; auto_renew: boolean; renewal_months: number | null; services: string[];
  max_clients: number | null; template_id: string | null; is_active: boolean; online_booking?: boolean;
}

/** Stand der Voraussetzungen für „Jetzt buchen“ (Stripe-Konto verbunden, Paket auf der veröffentlichten Website). */
export interface BookingReadiness { connect: boolean; onSite: boolean }

export function PackageForm({ pkg, templates, currency, booking }: {
  pkg?: PackageValues; templates: { id: string; name: string }[]; currency: string; booking?: BookingReadiness;
}) {
  const { t } = useT();
  const [state, action, pending] = useActionState(savePackageAction, initialState);
  const keep = useKeepForm(action, state);
  const err = useFieldError(state.fieldErrors);
  const [autoRenew, setAutoRenew] = useState(pkg?.auto_renew ?? true);
  return (
    <form {...keep} className="space-y-4">
      <FormError error={state.error} />
      <input type="hidden" name="id" value={pkg?.id ?? ""} />
      <input type="hidden" name="currency" value={pkg?.currency ?? currency} />
      <Field label={t("contracts.packages.fields.name")} error={err("name")}>{(p) => <Input {...p} name="name" required maxLength={120} defaultValue={pkg?.name} />}</Field>
      <Field label={t("contracts.packages.fields.description")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="description" rows={2} maxLength={4000} defaultValue={pkg?.description ?? ""} />}</Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={t("contracts.packages.fields.billing")}>{(p) => (
          <Select {...p} name="billing" defaultValue={pkg?.billing ?? "monthly"}>
            {BILLING.map((b) => <option key={b} value={b}>{t(`contracts.billing.${b}`)}</option>)}
          </Select>
        )}</Field>
        <Field label={`${t("contracts.packages.fields.price")} (${pkg?.currency ?? currency})`} hint={t("contracts.packages.fields.priceHint")} error={err("price")}>
          {(p) => <Input {...p} name="price" inputMode="decimal" maxLength={12} defaultValue={euros(pkg?.price_cents)} />}
        </Field>
        <Field label={t("contracts.packages.fields.duration")} hint={t("contracts.packages.fields.durationHint")} error={err("duration")}>
          {(p) => <Input {...p} type="number" name="duration" min={1} max={120} defaultValue={pkg?.duration_months ?? ""} />}
        </Field>
        <Field label={t("contracts.packages.fields.minTerm")} error={err("minTerm")}>{(p) => <Input {...p} type="number" name="minTerm" min={0} max={120} defaultValue={pkg?.min_term_months ?? 0} />}</Field>
        <Field label={t("contracts.packages.fields.notice")} error={err("notice")}>{(p) => <Input {...p} type="number" name="notice" min={0} max={365} defaultValue={pkg?.notice_days ?? 30} />}</Field>
        <Field label={t("contracts.packages.fields.trial")} error={err("trial")}>{(p) => <Input {...p} type="number" name="trial" min={0} max={90} defaultValue={pkg?.trial_days ?? 0} />}</Field>
      </div>
      <Checkbox name="autoRenew" checked={autoRenew} onChange={(e) => setAutoRenew(e.target.checked)} label={t("contracts.packages.fields.autoRenew")} />
      {autoRenew && (
        <Field label={t("contracts.packages.fields.renewalMonths")} error={err("renewal")}>{(p) => <Input {...p} type="number" name="renewal" min={1} max={24} required defaultValue={pkg?.renewal_months ?? 1} className="max-w-32" />}</Field>
      )}
      <Field label={t("contracts.packages.fields.services")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="services" rows={4} defaultValue={pkg?.services.join("\n") ?? ""} />}</Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("contracts.packages.fields.maxClients")} hint={t("contracts.packages.fields.maxClientsHint")} error={err("maxClients")}>
          {(p) => <Input {...p} type="number" name="maxClients" min={1} defaultValue={pkg?.max_clients ?? ""} />}
        </Field>
        <Field label={t("contracts.packages.fields.template")}>{(p) => (
          <Select {...p} name="templateId" defaultValue={pkg?.template_id ?? templates[0]?.id ?? ""}>
            <option value="">{t("contracts.packages.fields.templateNone")}</option>
            {templates.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </Select>
        )}</Field>
      </div>
      <Checkbox name="isActive" defaultChecked={pkg?.is_active ?? true} label={t("contracts.packages.fields.isActive")} />
      <div className="space-y-2 rounded-lg border border-line p-3">
        <Checkbox name="onlineBooking" defaultChecked={pkg?.online_booking ?? false} label={t("packageBooking.coach.toggle")} />
        <p className="text-xs text-fg-3">{t("packageBooking.coach.toggleHint")}</p>
        {booking && (
          <ul className="space-y-1 text-xs">
            <li className={booking.connect ? "text-success" : "text-warning"}>
              {booking.connect ? t("packageBooking.coach.connectOk") : <>{t("packageBooking.coach.connectMissing")} <Link href="/app/zahlungen/einstellungen" className="text-gold underline">{t("packageBooking.coach.connectLink")}</Link></>}
            </li>
            <li className={booking.onSite ? "text-success" : "text-warning"}>
              {booking.onSite ? t("packageBooking.coach.siteOk") : <>{t("packageBooking.coach.siteMissing")} <Link href="/app/website" className="text-gold underline">{t("packageBooking.coach.siteLink")}</Link></>}
            </li>
          </ul>
        )}
      </div>
      <div className="flex items-center justify-end gap-3">
        <Saved state={state} />
        <Button type="submit" loading={pending}>{pkg ? t("common.save") : t("common.create")}</Button>
      </div>
    </form>
  );
}

export function ArchivePackageButton({ id }: { id: string }) {
  const { t } = useT();
  const router = useRouter();
  return <ConfirmButton label={t("contracts.packages.archive")} question={t("common.confirm")} confirmLabel={t("contracts.packages.archive")}
    onConfirm={async () => { const r = await archivePackageAction(id); if (r.ok) router.refresh(); }} />;
}

// ---------------------------------------------------------------------------
// Vorlagen
// ---------------------------------------------------------------------------

export function TemplateForm({ tpl, defaultName, defaultBody }: { tpl?: { id: string; name: string; body: string; reviewed_at: string | null }; defaultName?: string; defaultBody?: string }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveTemplateAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="space-y-4">
      <FormError error={state.error} />
      <input type="hidden" name="id" value={tpl?.id ?? ""} />
      <Field label={t("contracts.templates.fields.name")}>{(p) => <Input {...p} name="name" required maxLength={120} defaultValue={tpl?.name ?? defaultName ?? ""} />}</Field>
      <Field label={t("contracts.templates.fields.body")}>{(p) => <Textarea {...p} name="body" rows={24} required maxLength={60000} className="font-mono text-xs" defaultValue={tpl?.body ?? defaultBody ?? ""} />}</Field>
      <details className="rounded-lg border border-line p-3 text-sm">
        <summary className="cursor-pointer font-medium">{t("contracts.templates.placeholders")}</summary>
        <p className="mt-2 flex flex-wrap gap-2">{CONTRACT_PLACEHOLDERS.map((k) => <code key={k} className="rounded bg-surface-2 px-1.5 py-0.5 text-xs">{`{${k}}`}</code>)}</p>
      </details>
      {tpl && <Checkbox name="reviewed" defaultChecked={Boolean(tpl.reviewed_at)} label={t("contracts.templates.reviewedCheck")} />}
      <div className="flex items-center justify-end gap-3">
        <Saved state={state} />
        <Button type="submit" loading={pending}>{tpl ? t("common.save") : t("common.create")}</Button>
      </div>
    </form>
  );
}

export function ArchiveTemplateButton({ id }: { id: string }) {
  const { t } = useT();
  return <ConfirmButton label={t("contracts.templates.archive")} question={t("common.confirm")} confirmLabel={t("contracts.templates.archive")} onConfirm={() => archiveTemplateAction(id)} />;
}

// ---------------------------------------------------------------------------
// Vertrag (Entwurf)
// ---------------------------------------------------------------------------

export interface ContractDraft {
  id: string; client_id: string; package_id: string | null; template_id: string | null; lead_id: string | null; title: string; billing: Billing;
  price_cents: number | null; currency: string; start_date: string; end_date: string | null; min_term_end: string | null; notice_days: number;
  trial_days: number; auto_renew: boolean; renewal_months: number | null; services: string[]; individual_terms: string | null;
}

export function ContractForm({ contract, clients, packages, templates, defaults, currency }: {
  contract?: ContractDraft; clients: { id: string; name: string }[]; packages: PackageValues[]; templates: { id: string; name: string }[];
  defaults: { clientId?: string; packageId?: string; leadId?: string; leadName?: string; start: string }; currency: string;
}) {
  const { t } = useT();
  const [state, action, pending] = useActionState(contract ? updateContractDraftAction : createContractAction, initialState);
  const keep = useKeepForm(action, state);
  const err = useFieldError(state.fieldErrors);
  const [packageId, setPackageId] = useState(contract?.package_id ?? defaults.packageId ?? "");
  const [start, setStart] = useState(contract?.start_date ?? defaults.start);
  const pkg = packages.find((p) => p.id === packageId);
  // Paketwerte als Vorbelegung (nur bei Neuanlage oder Paketwechsel)
  const useContract = contract && contract.package_id === packageId;
  const v = useContract ? contract : {
    title: pkg?.name ?? "", billing: pkg?.billing ?? "monthly", price_cents: pkg?.price_cents ?? null, currency: pkg?.currency ?? currency,
    end_date: termEnd(start, pkg?.duration_months), min_term_end: pkg?.min_term_months ? termEnd(start, pkg.min_term_months) : null,
    notice_days: pkg?.notice_days ?? 30, trial_days: pkg?.trial_days ?? 0, auto_renew: pkg?.auto_renew && Boolean(pkg?.duration_months) ? true : false,
    renewal_months: pkg?.renewal_months ?? null, services: pkg?.services ?? [], individual_terms: null, template_id: pkg?.template_id ?? templates[0]?.id ?? null,
  };
  const [autoRenew, setAutoRenew] = useState(v.auto_renew);
  return (
    <form {...keep} className="space-y-4">
      <FormError error={state.error} />
      {contract && <input type="hidden" name="id" value={contract.id} />}
      <input type="hidden" name="leadId" value={contract?.lead_id ?? defaults.leadId ?? ""} />
      <input type="hidden" name="currency" value={v.currency} />
      {defaults.leadName && <p className="text-sm text-fg-2">{t("contracts.fields.lead", { name: defaults.leadName })}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        {contract ? <input type="hidden" name="clientId" value={contract.client_id} /> : (
          <Field label={t("contracts.fields.client")} error={err("clientId")}>{(p) => (
            <Select {...p} name="clientId" required defaultValue={defaults.clientId ?? ""}>
              <option value="">–</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          )}</Field>
        )}
        <Field label={t("contracts.fields.package")}>{(p) => (
          <Select {...p} name="packageId" value={packageId} onChange={(e) => { setPackageId(e.target.value); const np = packages.find((x) => x.id === e.target.value); setAutoRenew(Boolean(np?.auto_renew && np?.duration_months)); }}>
            <option value="">{t("contracts.fields.packageNone")}</option>
            {packages.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </Select>
        )}</Field>
      </div>
      <div key={`${packageId}|${start}`} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("contracts.fields.title")} error={err("title")}>{(p) => <Input {...p} name="title" required maxLength={160} defaultValue={v.title} />}</Field>
          <Field label={t("contracts.fields.template")}>{(p) => (
            <Select {...p} name="templateId" defaultValue={v.template_id ?? ""}>
              <option value="">{t("contracts.packages.fields.templateNone")}</option>
              {templates.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </Select>
          )}</Field>
          <Field label={t("contracts.fields.billing")}>{(p) => (
            <Select {...p} name="billing" defaultValue={v.billing}>
              {BILLING.map((b) => <option key={b} value={b}>{t(`contracts.billing.${b}`)}</option>)}
            </Select>
          )}</Field>
          <Field label={`${t("contracts.fields.price")} (${v.currency})`} hint={t("contracts.packages.fields.priceHint")} error={err("price")}>
            {(p) => <Input {...p} name="price" inputMode="decimal" maxLength={12} defaultValue={euros(v.price_cents)} />}
          </Field>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={t("contracts.fields.start")} error={err("start")}>{(p) => <Input {...p} type="date" name="start" required value={start} onChange={(e) => setStart(e.target.value)} />}</Field>
        <div key={`${packageId}|${start}|dates`} className="contents">
          <Field label={t("contracts.fields.end")} hint={t("contracts.fields.endHint")} error={err("end")}>{(p) => <Input {...p} type="date" name="end" defaultValue={v.end_date ?? ""} />}</Field>
          <Field label={t("contracts.fields.minTermEnd")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} type="date" name="minTermEnd" defaultValue={v.min_term_end ?? ""} />}</Field>
          <Field label={t("contracts.fields.notice")}>{(p) => <Input {...p} type="number" name="notice" min={0} max={365} defaultValue={v.notice_days} />}</Field>
          <Field label={t("contracts.fields.trial")}>{(p) => <Input {...p} type="number" name="trial" min={0} max={90} defaultValue={v.trial_days} />}</Field>
        </div>
      </div>
      <Checkbox name="autoRenew" checked={autoRenew} onChange={(e) => setAutoRenew(e.target.checked)} label={t("contracts.fields.autoRenew")} />
      {autoRenew && <Field label={t("contracts.fields.renewalMonths")} error={err("renewal")}>{(p) => <Input {...p} type="number" name="renewal" min={1} max={24} required defaultValue={v.renewal_months ?? 1} className="max-w-32" />}</Field>}
      <div key={`${packageId}|text`} className="space-y-4">
        <Field label={t("contracts.fields.services")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="services" rows={4} defaultValue={v.services.join("\n")} />}</Field>
        <Field label={t("contracts.fields.terms")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="terms" rows={3} maxLength={8000} defaultValue={v.individual_terms ?? ""} />}</Field>
      </div>
      <div className="flex items-center justify-end gap-3">
        <Saved state={state} />
        <Button type="submit" loading={pending}>{contract ? t("common.save") : t("common.create")}</Button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Statusaktionen
// ---------------------------------------------------------------------------

export function ContractStaffActions({ id, status, hasEnd, cancelDate }: { id: string; status: string; hasEnd: boolean; cancelDate: string | null }) {
  const { t } = useT();
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [months, setMonths] = useState(1);
  const [reason, setReason] = useState("");
  const [busy, start] = useTransition();
  const run = async (fn: () => Promise<{ ok: boolean; error?: string } | void>) => {
    setError(undefined);
    const r = await fn();
    if (r && !r.ok) setError(r.error); else router.refresh();
  };
  return (
    <div className="space-y-4">
      <ErrorText error={error} />
      {status === "draft" && (
        <div className="flex flex-wrap gap-2">
          <ConfirmButton variant="secondary" size="md" label={t("contracts.detail.send")} question={t("contracts.detail.sendConfirm")} confirmLabel={t("contracts.detail.send")}
            onConfirm={() => run(() => sendContractAction(id))} />
          <ConfirmButton label={t("contracts.detail.delete")} question={t("common.confirm")} confirmLabel={t("contracts.detail.delete")} onConfirm={() => run(() => deleteContractAction(id))} />
        </div>
      )}
      {status === "pending" && (
        <ConfirmButton label={t("contracts.detail.withdraw")} question={t("contracts.detail.withdrawConfirm")} confirmLabel={t("contracts.detail.withdraw")} onConfirm={() => run(() => withdrawContractAction(id))} />
      )}
      {status === "void" && (
        <ConfirmButton label={t("contracts.detail.delete")} question={t("common.confirm")} confirmLabel={t("contracts.detail.delete")} onConfirm={() => run(() => deleteContractAction(id))} />
      )}
      {status === "active" && hasEnd && (
        <div className="flex flex-wrap items-end gap-2">
          <Field label={t("contracts.detail.renewMonths")}>{(p) => <Input {...p} type="number" min={1} max={60} value={months} onChange={(e) => setMonths(Number(e.target.value) || 1)} className="w-24" />}</Field>
          <Button variant="secondary" loading={busy} onClick={() => start(() => run(() => renewContractAction(id, months)))}>{t("contracts.detail.renew")}</Button>
        </div>
      )}
      {status === "active" && cancelDate && (
        <div className="space-y-2 rounded-lg border border-line p-3">
          <p className="text-sm text-fg-2">{t("contracts.detail.cancelInfo", { date: cancelDate })}</p>
          <Field label={t("contracts.detail.cancelReason")}>{(p) => <Input {...p} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
          <ConfirmButton variant="secondary" label={t("contracts.detail.cancel")} question={t("contracts.detail.cancelConfirm", { date: cancelDate })} confirmLabel={t("contracts.detail.cancel")}
            onConfirm={() => run(() => cancelContractAction(id, reason, "staff"))} />
        </div>
      )}
      {(status === "active" || status === "cancelled") && (
        <ConfirmButton label={t("contracts.detail.end")} question={t("contracts.detail.endConfirm")} confirmLabel={t("contracts.detail.end")} onConfirm={() => run(() => endContractAction(id))} />
      )}
    </div>
  );
}

export function ClientContractActions({ id, status, sha, cancelDate }: { id: string; status: string; sha: string | null; cancelDate: string | null }) {
  const { t } = useT();
  const router = useRouter();
  const [checked, setChecked] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();
  const [busy, start] = useTransition();
  if (status === "pending" && sha) {
    return (
      <div className="space-y-3 rounded-xl border border-gold/40 p-4 print:hidden">
        <Checkbox checked={checked} onChange={(e) => setChecked(e.target.checked)} label={t("contracts.client.acceptCheck")} />
        <ErrorText error={error} />
        <Button disabled={!checked} loading={busy} onClick={() => start(async () => {
          const r = await acceptContractAction(id, sha);
          if (!r.ok) setError(r.error); else router.refresh();
        })}>{t("contracts.client.accept")}</Button>
      </div>
    );
  }
  if (status === "active" && cancelDate) {
    return (
      <div className="space-y-2 rounded-xl border border-line p-4 print:hidden">
        <h2 className="font-medium">{t("contracts.client.cancelTitle")}</h2>
        <p className="text-sm text-fg-2">{t("contracts.detail.cancelInfo", { date: cancelDate })}</p>
        <Field label={t("contracts.detail.cancelReason")}>{(p) => <Input {...p} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
        <ErrorText error={error} />
        <ConfirmButton variant="secondary" label={t("contracts.detail.cancel")} question={t("contracts.detail.cancelConfirm", { date: cancelDate })} confirmLabel={t("contracts.detail.cancel")}
          onConfirm={async () => { const r = await cancelContractAction(id, reason, "client"); if (!r.ok) setError(r.error); else router.refresh(); }} />
      </div>
    );
  }
  return null;
}

export function LeadOfferForm({ leadId, packages, current }: { leadId: string; packages: { id: string; name: string }[]; current: string | null }) {
  const { t } = useT();
  const router = useRouter();
  const [value, setValue] = useState(current ?? "");
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, start] = useTransition();
  return (
    <div className="space-y-3">
      <p className="text-xs text-fg-3">{t("contracts.offer.text")}</p>
      <Field label={t("contracts.offer.package")}>{(p) => (
        <Select {...p} value={value} onChange={(e) => { setValue(e.target.value); setSaved(false); }}>
          <option value="">{t("contracts.fields.packageNone")}</option>
          {packages.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </Select>
      )}</Field>
      <ErrorText error={error} />
      <div className="flex items-center justify-end gap-2">
        {saved && <span role="status" className="text-sm text-success">{t("contracts.offer.saved")}</span>}
        <Button size="sm" loading={busy} onClick={() => start(async () => {
          const r = await saveLeadOfferAction(leadId, value);
          if (!r.ok) setError(r.error); else { setError(undefined); setSaved(true); router.refresh(); }
        })}>{t("contracts.offer.save")}</Button>
      </div>
    </div>
  );
}
