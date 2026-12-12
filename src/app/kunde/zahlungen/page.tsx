import Link from "next/link";
import { getT } from "@/i18n/server";
import { formatDate, formatMoney } from "@/i18n/format";
import { requireClient } from "@/server/auth";
import { isOverdue, loadPaymentSettings, loadPayments } from "@/server/payments";
import { requestTime } from "@/lib/time";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { buttonClasses } from "@/components/ui/button";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { PaymentStatusBadge } from "@/components/payments/payment-status";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("payments");

export default async function ClientPaymentsPage({ searchParams }: PageProps<"/kunde/zahlungen">) {
  const { clientId, membership } = await requireClient();
  const { t, locale } = await getT();
  const sp = await searchParams;
  const [payments, settings] = await Promise.all([loadPayments({ clientId }), loadPaymentSettings(membership.organizationId)]);
  const now = new Date(requestTime()).toISOString();
  const today = now.slice(0, 10);
  const open = payments.filter((p) => ["open", "failed"].includes(p.status));
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title={t("payments.clientTitle")} description={t("payments.clientSubtitle")} />
      {sp.zahlung === "erfolg" && <Alert tone="success">{t("billing.checkoutSuccess")}</Alert>}
      {sp.zahlung === "abgebrochen" && <Alert tone="info">{t("billing.checkoutCancelled")}</Alert>}
      {sp.kurs === "angefragt" && <Alert tone="success">{t("courses.purchaseRequested")}</Alert>}
      <Card>
        {payments.length === 0 ? <p className="p-4 text-sm text-fg-2">{t("payments.clientEmpty")}</p> : (
          <ul className="divide-y divide-line">
            {payments.map((p) => {
              const link = p.status === "open" && p.checkout_url && p.checkout_expires_at && p.checkout_expires_at > now ? p.checkout_url : null;
              return (
                <li key={p.id} className="flex min-h-14 flex-wrap items-center gap-3 px-4 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{p.description}</span>
                    <span className="block text-xs text-fg-3">
                      {formatMoney(p.amount_cents, locale, p.currency)}
                      {p.due_date ? ` · ${t("payments.dueOn", { date: formatDate(p.due_date, locale) })}` : ""}
                      {p.invoice_number ? ` · ${p.invoice_number}` : ""}
                    </span>
                  </span>
                  <PaymentStatusBadge status={p.status} overdue={isOverdue(p, today)} t={t} />
                  {p.invoice_number && <Link href={`/kunde/zahlungen/${p.id}`} className={buttonClasses("ghost", "sm")}>{t("payments.invoice.view")}</Link>}
                  {link && <a href={link} className={buttonClasses("primary", "sm")} rel="noopener noreferrer">{t("payments.clientPay")}</a>}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      {open.length > 0 && settings?.iban && (
        <Card>
          <CardHeader title={t("payments.clientTransfer")} />
          <CardBody className="space-y-1 text-sm">
            <p className="text-fg-2">{t("payments.invoice.payTo")}</p>
            <p>{settings.account_holder}</p>
            <p className="font-mono">IBAN {settings.iban}{settings.bic ? ` · BIC ${settings.bic}` : ""}</p>
            {settings.bank_name && <p>{settings.bank_name}</p>}
          </CardBody>
        </Card>
      )}
    </div>
  );
}
