"use client";

import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState, useState, useTransition } from "react";
import { Copy, Link2 } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormError, useFieldError } from "@/components/ui/form-message";
import { initialState, type ActionState } from "@/lib/action-state";
import {
  connectStripeAction, createPaymentAction, createPaymentLinkAction, deletePaymentAction, issueInvoiceAction, markPaymentFailedAction,
  recordPaymentAction, refreshConnectAction, refundPaymentAction, reopenPaymentAction, savePaymentSettingsAction, updatePaymentAction, voidPaymentAction,
} from "@/server/payment-actions";

const METHODS = ["bank_transfer", "cash", "card_terminal", "paypal", "other"] as const;

function Saved({ state }: { state: ActionState }) {
  const { t } = useT();
  return state.ok && state.message ? <Alert tone="success">{t(state.message as MessageKey)}</Alert> : null;
}

export interface PaymentDefaults {
  id?: string; clientId?: string; contractId?: string | null; description?: string; amount?: string; dueDate?: string | null; periodStart?: string | null; periodEnd?: string | null;
}

export function PaymentForm({ clients, contracts, defaults }: {
  clients?: { id: string; name: string }[]; contracts?: { id: string; title: string; client_id: string }[]; defaults: PaymentDefaults;
}) {
  const { t } = useT();
  const editing = Boolean(defaults.id);
  const [state, action, pending] = useActionState(editing ? updatePaymentAction : createPaymentAction, initialState);
  const keep = useKeepForm(action, state);
  const fe = useFieldError(state.fieldErrors);
  const [clientId, setClientId] = useState(defaults.clientId ?? "");
  const clientContracts = (contracts ?? []).filter((c) => c.client_id === clientId);
  return (
    <form {...keep} className="space-y-4">
      {editing && <input type="hidden" name="id" value={defaults.id} />}
      <FormError error={state.error} />
      <Saved state={state} />
      {!editing && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("payments.fields.client")}>{(p) => (
            <Select {...p} name="clientId" required value={clientId} onChange={(e) => setClientId(e.target.value)}>
              <option value="">–</option>
              {clients?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          )}</Field>
          <Field label={t("payments.fields.contract")}>{(p) => (
            <Select {...p} name="contractId" defaultValue={defaults.contractId ?? ""} key={clientId}>
              <option value="">{t("payments.fields.noContract")}</option>
              {clientContracts.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </Select>
          )}</Field>
        </div>
      )}
      <Field label={t("payments.fields.description")} hint={t("payments.fields.descriptionHint")}>{(p) => (
        <Input {...p} name="description" required maxLength={200} defaultValue={defaults.description} />
      )}</Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={`${t("payments.fields.amount")} (EUR)`} error={fe("amount")}>{(p) => <Input {...p} name="amount" required inputMode="decimal" defaultValue={defaults.amount} placeholder="0,00" />}</Field>
        <Field label={t("payments.fields.dueDate")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="dueDate" type="date" defaultValue={defaults.dueDate ?? ""} />}</Field>
        <Field label={t("payments.fields.periodStart")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="periodStart" type="date" defaultValue={defaults.periodStart ?? ""} />}</Field>
        <Field label={t("payments.fields.periodEnd")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="periodEnd" type="date" defaultValue={defaults.periodEnd ?? ""} />}</Field>
      </div>
      <Button type="submit" loading={pending}>{editing ? t("common.save") : t("payments.newPayment")}</Button>
    </form>
  );
}

export function RecordPaymentForm({ id, today }: { id: string; today: string }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(recordPaymentAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="space-y-4" aria-label={t("payments.actions.record")}>
      <input type="hidden" name="id" value={id} />
      <FormError error={state.error} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={t("payments.fields.method")}>{(p) => (
          <Select {...p} name="method" defaultValue="bank_transfer">{METHODS.map((m) => <option key={m} value={m}>{t(`payments.methods.${m}`)}</option>)}</Select>
        )}</Field>
        <Field label={t("payments.fields.paidAt")}>{(p) => <Input {...p} name="paidAt" type="date" defaultValue={today} max={today} />}</Field>
        <Field label={t("payments.fields.reference")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="reference" maxLength={120} />}</Field>
      </div>
      <Button type="submit" loading={pending}>{t("payments.actions.recordSubmit")}</Button>
    </form>
  );
}

export function RefundForm({ id, stripe }: { id: string; stripe: boolean }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(refundPaymentAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="flex flex-wrap items-end gap-3" aria-label={t("payments.actions.refund")}>
      <input type="hidden" name="id" value={id} />
      <div className="w-full"><FormError error={state.error} /><Saved state={state} /></div>
      <Field label={`${t("payments.fields.refundAmount")} (EUR)`}>{(p) => <Input {...p} name="amount" required inputMode="decimal" className="w-40" />}</Field>
      <Button type="submit" variant="secondary" loading={pending}>{stripe ? t("payments.actions.refundStripe") : t("payments.actions.refund")}</Button>
    </form>
  );
}

export function InvoiceForm({ id, defaults }: { id: string; defaults: { name: string; address?: string; postalCode?: string; city?: string; country?: string } }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(issueInvoiceAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="space-y-4" aria-label={t("payments.invoice.issue")}>
      <input type="hidden" name="id" value={id} />
      <FormError error={state.error} />
      <p className="text-sm text-fg-2">{t("payments.invoice.issueHint")}</p>
      <fieldset className="space-y-3">
        <legend className="mb-1 text-sm font-medium">{t("payments.invoice.recipient")}</legend>
        <Field label={t("payments.invoice.name")}>{(p) => <Input {...p} name="name" required maxLength={160} defaultValue={defaults.name} />}</Field>
        <Field label={t("payments.invoice.address")}>{(p) => <Input {...p} name="address" required maxLength={200} defaultValue={defaults.address} />}</Field>
        <div className="grid gap-3 sm:grid-cols-[120px_1fr_1fr]">
          <Field label={t("payments.invoice.postalCode")}>{(p) => <Input {...p} name="postalCode" maxLength={20} defaultValue={defaults.postalCode} />}</Field>
          <Field label={t("payments.invoice.city")}>{(p) => <Input {...p} name="city" required maxLength={100} defaultValue={defaults.city} />}</Field>
          <Field label={t("payments.invoice.country")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="country" maxLength={60} defaultValue={defaults.country} />}</Field>
        </div>
      </fieldset>
      <Button type="submit" loading={pending}>{t("payments.invoice.issue")}</Button>
    </form>
  );
}

type Simple = { ok: true; url?: string } | { ok: false; error: string };
function useSimple() {
  const { t } = useT();
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<Simple>, onUrl?: (url: string) => void) => start(async () => {
    setError(null);
    const r = await fn();
    if (!r.ok) setError(t(r.error as MessageKey));
    else if (r.url && onUrl) onUrl(r.url);
  });
  return { busy, error, run };
}

export function PaymentStatusActions({ id, status, canDelete }: { id: string; status: string; canDelete: boolean }) {
  const { t } = useT();
  const { busy, error, run } = useSimple();
  return (
    <div className="space-y-2">
      {error && <Alert tone="danger">{error}</Alert>}
      <div className="flex flex-wrap gap-2">
        {status === "open" && <Button variant="secondary" size="sm" loading={busy} onClick={() => run(() => markPaymentFailedAction(id))}>{t("payments.actions.failed")}</Button>}
        {status === "failed" && <Button variant="secondary" size="sm" loading={busy} onClick={() => run(() => reopenPaymentAction(id))}>{t("payments.actions.reopen")}</Button>}
        {["open", "failed"].includes(status) && (
          <ConfirmButton label={t("payments.actions.void")} question={t("payments.actions.voidQuestion")} onConfirm={async () => run(() => voidPaymentAction(id))} />
        )}
        {canDelete && (
          <ConfirmButton variant="danger" label={t("payments.actions.delete")} question={t("payments.actions.deleteQuestion")} onConfirm={async () => run(() => deletePaymentAction(id))} />
        )}
      </div>
    </div>
  );
}

export function PaymentLinkPanel({ id, url, enabled }: { id: string; url: string | null; enabled: boolean }) {
  const { t } = useT();
  const { busy, error, run } = useSimple();
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-2">
      {error && <Alert tone="danger">{error}</Alert>}
      {url ? (
        <div className="flex flex-wrap items-center gap-2">
          <Input readOnly value={url} aria-label={t("payments.link.title")} className="min-w-0 flex-1" />
          <Button variant="secondary" size="sm" onClick={async () => { await navigator.clipboard.writeText(url); setCopied(true); }}>
            <Copy className="size-4" aria-hidden />{copied ? t("payments.actions.copied") : t("payments.actions.copyLink")}
          </Button>
        </div>
      ) : (
        <Button variant="secondary" size="sm" disabled={!enabled} loading={busy} onClick={() => run(() => createPaymentLinkAction(id))}>
          <Link2 className="size-4" aria-hidden />{t("payments.actions.paymentLink")}
        </Button>
      )}
    </div>
  );
}

export function ConnectPanel({ enabled, hasAccount }: { enabled: boolean; hasAccount: boolean }) {
  const { t } = useT();
  const { busy, error, run } = useSimple();
  return (
    <div className="space-y-2">
      {error && <Alert tone="danger">{error}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button disabled={!enabled} loading={busy} onClick={() => run(connectStripeAction, (url) => window.location.assign(url))}>
          {hasAccount ? t("payments.settings.connectContinue") : t("payments.settings.connectButton")}
        </Button>
        {hasAccount && <Button variant="secondary" disabled={!enabled} loading={busy} onClick={() => run(refreshConnectAction)}>{t("payments.settings.connectRefresh")}</Button>}
      </div>
    </div>
  );
}

export interface SettingsValues {
  exists: boolean; invoice_prefix: string; next_invoice_number: number; tax_mode: string; tax_rate: string; tax_number: string; payment_terms_days: number;
  account_holder: string; iban: string; bic: string; bank_name: string; invoice_footer: string;
}

export function PaymentSettingsForm({ initial }: { initial: SettingsValues }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(savePaymentSettingsAction, initialState);
  const keep = useKeepForm(action, state);
  const fe = useFieldError(state.fieldErrors);
  const [mode, setMode] = useState(initial.tax_mode);
  return (
    <form {...keep} className="space-y-6">
      <FormError error={state.error} />
      <Saved state={state} />
      <fieldset className="space-y-4">
        <legend className="text-base font-semibold">{t("payments.settings.invoice")}</legend>
        <p className="text-sm text-fg-2">{t("payments.settings.issuerHint")}</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t("payments.settings.prefix")}>{(p) => <Input {...p} name="invoice_prefix" maxLength={12} pattern="[A-Za-z0-9._/\-]{0,12}" defaultValue={initial.invoice_prefix} />}</Field>
          <Field label={t("payments.settings.nextNumber")} hint={t("payments.settings.nextNumberHint")}>{(p) => (
            <Input {...p} name="next_invoice_number" type="number" min={1} defaultValue={initial.next_invoice_number} disabled={initial.exists} />
          )}</Field>
          <Field label={t("payments.settings.terms")}>{(p) => <Input {...p} name="payment_terms_days" type="number" min={0} max={120} defaultValue={initial.payment_terms_days} />}</Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t("payments.settings.taxMode")}>{(p) => (
            <Select {...p} name="tax_mode" value={mode} onChange={(e) => setMode(e.target.value)}>
              {(["standard", "small_business", "none"] as const).map((m) => <option key={m} value={m}>{t(`payments.settings.taxModes.${m}`)}</option>)}
            </Select>
          )}</Field>
          <Field label={t("payments.settings.taxRate")}>{(p) => <Input {...p} name="tax_rate" inputMode="decimal" defaultValue={initial.tax_rate} readOnly={mode !== "standard"} />}</Field>
          <Field label={t("payments.settings.taxNumber")} hint={t("payments.settings.taxNumberHint")}>{(p) => <Input {...p} name="tax_number" maxLength={40} defaultValue={initial.tax_number} />}</Field>
        </div>
        <Field label={t("payments.settings.footer")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="invoice_footer" rows={3} maxLength={2000} defaultValue={initial.invoice_footer} />}</Field>
      </fieldset>
      <fieldset className="space-y-4">
        <legend className="text-base font-semibold">{t("payments.settings.bank")}</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("payments.settings.holder")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="account_holder" maxLength={120} defaultValue={initial.account_holder} />}</Field>
          <Field label={t("payments.settings.iban")} optionalLabel={t("common.optional")} error={fe("iban")}>{(p) => <Input {...p} name="iban" maxLength={42} defaultValue={initial.iban} />}</Field>
          <Field label={t("payments.settings.bic")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="bic" maxLength={11} defaultValue={initial.bic} />}</Field>
          <Field label={t("payments.settings.bankName")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="bank_name" maxLength={120} defaultValue={initial.bank_name} />}</Field>
        </div>
      </fieldset>
      <Button type="submit" loading={pending}>{t("common.save")}</Button>
    </form>
  );
}
