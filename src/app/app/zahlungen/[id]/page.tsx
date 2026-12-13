import Link from "next/link";
import { notFound } from "next/navigation";
import { FileText } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate, formatDateTime, formatMoney } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { requirePermission } from "@/server/auth";
import { isOverdue, loadCorrections, loadLastRecipient, loadPayment, loadPaymentAccount, type InvoiceSnapshot } from "@/server/payments";
import { CorrectionList } from "@/components/payments/correction-list";
import { loadOrgTz } from "@/server/calendar";
import { connectConfig } from "@/lib/stripe";
import { dayInTz } from "@/lib/calendar";
import { centsToInput } from "@/lib/money";
import { requestTime } from "@/lib/time";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { PaymentStatusBadge } from "@/components/payments/payment-status";
import { InvoiceForm, PaymentForm, PaymentLinkPanel, PaymentStatusActions, RecordPaymentForm, RefundForm } from "@/components/payments/payment-forms";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("payment");

export default async function PaymentDetailPage({ params, searchParams }: PageProps<"/app/zahlungen/[id]">) {
  const { membership, permissions } = await requirePermission("payments.view");
  const { id } = await params;
  const sp = await searchParams;
  const p = await loadPayment(id);
  if (!p) notFound();
  const { t, locale } = await getT();
  const canManage = permissions.has("payments.manage");
  const [tz, account, recipient, corrections] = await Promise.all([
    loadOrgTz(membership.organizationId), loadPaymentAccount(membership.organizationId), canManage && !p.invoice_number ? loadLastRecipient(p.client_id) : null,
    p.invoice_number ? loadCorrections(p.id) : [],
  ]);
  const today = dayInTz(new Date(requestTime()), tz);
  const clientName = `${p.clients?.first_name ?? ""} ${p.clients?.last_name ?? ""}`.trim();
  const editable = canManage && p.status === "open" && !p.invoice_number && !p.stripe_checkout_session_id;
  const inv = p.invoice as unknown as InvoiceSnapshot | null;
  const connectReady = connectConfig().enabled && !!account?.charges_enabled;
  const linkActive = p.checkout_url && p.checkout_expires_at && p.checkout_expires_at > new Date(requestTime()).toISOString() ? p.checkout_url : null;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={`${t("payments.detail")}: ${p.description}`} description={clientName} actions={
        inv && <ButtonLink href={`/app/zahlungen/${p.id}/rechnung`} variant="secondary"><FileText className="size-4" aria-hidden />{t("payments.invoice.view")}</ButtonLink>
      } />
      {sp.neu === "1" && <Alert tone="success">{t("payments.created")}</Alert>}
      <Card>
        <CardBody className="space-y-2 text-sm">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-2xl font-semibold tabular-nums">{formatMoney(p.amount_cents, locale, p.currency)}</span>
            <PaymentStatusBadge status={p.status} overdue={isOverdue(p, today)} t={t} />
          </div>
          <p><Link className="text-gold hover:underline" href={`/app/kunden/${p.client_id}`}>{clientName}</Link>
            {p.coaching_contracts && <> · <Link className="text-gold hover:underline" href={`/app/vertraege/${p.contract_id}`}>{p.coaching_contracts.title}</Link></>}</p>
          {p.due_date && <p className="text-fg-2">{t("payments.dueOn", { date: formatDate(p.due_date, locale) })}</p>}
          {p.paid_at && p.method && <p className="text-fg-2">{t("payments.paidOn", { date: formatDateTime(p.paid_at, locale, tz), method: t(`payments.methods.${p.method}` as MessageKey) })}{p.reference ? ` · ${p.reference}` : ""}</p>}
          {p.refunded_cents > 0 && <p className="text-fg-2">{t("payments.refunded", { amount: formatMoney(p.refunded_cents, locale, p.currency) })}</p>}
          {p.invoice_number && <p className="text-fg-2">{t("payments.invoice.number")}: {p.invoice_number}</p>}
          {canManage && <PaymentStatusActions id={p.id} status={p.status} canDelete={editable} />}
        </CardBody>
      </Card>

      <CorrectionList items={corrections} hrefBase={`/app/zahlungen/${p.id}/korrektur`} t={t} locale={locale} />

      {canManage && ["open", "failed"].includes(p.status) && (
        <Card>
          <CardHeader title={t("payments.actions.record")} />
          <CardBody><RecordPaymentForm id={p.id} today={today} /></CardBody>
        </Card>
      )}
      {canManage && p.status === "open" && (
        <Card>
          <CardHeader title={t("payments.link.title")} description={t("payments.link.hint")} />
          <CardBody className="space-y-2">
            {!connectReady && <p className="text-sm text-fg-2">{t("payments.link.notReady")}</p>}
            {linkActive && p.checkout_expires_at && <p className="text-sm text-fg-2">{t("payments.link.active", { date: formatDateTime(p.checkout_expires_at, locale, tz) })}</p>}
            <PaymentLinkPanel id={p.id} url={linkActive} enabled={connectReady} />
          </CardBody>
        </Card>
      )}
      {canManage && ["paid", "partially_refunded"].includes(p.status) && (
        <Card>
          <CardHeader title={t("payments.actions.refund")} />
          <CardBody><RefundForm id={p.id} stripe={p.method === "stripe"} /></CardBody>
        </Card>
      )}
      {canManage && !p.invoice_number && p.status !== "void" && (
        <Card>
          <CardHeader title={t("payments.invoice.issue")} />
          <CardBody className="space-y-3">
            <Alert tone="warning">{t("payments.invoice.draftNotice")}</Alert>
            <InvoiceForm id={p.id} defaults={{ name: recipient?.name ?? clientName, address: recipient?.address, postalCode: recipient?.postalCode, city: recipient?.city, country: recipient?.country }} />
          </CardBody>
        </Card>
      )}
      {editable && (
        <Card>
          <CardHeader title={t("common.edit")} />
          <CardBody>
            <PaymentForm defaults={{ id: p.id, description: p.description, amount: centsToInput(p.amount_cents), dueDate: p.due_date, periodStart: p.service_period_start, periodEnd: p.service_period_end }} />
          </CardBody>
        </Card>
      )}
    </div>
  );
}
