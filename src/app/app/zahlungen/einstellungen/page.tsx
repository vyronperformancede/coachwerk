import { getT } from "@/i18n/server";
import { requirePermission } from "@/server/auth";
import { loadPaymentAccount, loadPaymentSettings } from "@/server/payments";
import { connectConfig } from "@/lib/stripe";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge, PageHeader } from "@/components/ui/feedback";
import { ConnectPanel, PaymentSettingsForm } from "@/components/payments/payment-forms";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("paymentSettings");

export default async function PaymentSettingsPage() {
  const { membership } = await requirePermission("payments.manage");
  const { t } = await getT();
  const [s, account] = await Promise.all([loadPaymentSettings(membership.organizationId), loadPaymentAccount(membership.organizationId)]);
  const cfg = connectConfig();
  const connectState = !account ? "none" : account.charges_enabled ? "ready" : "pending";
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t("payments.settings.title")} />
      <Alert tone="warning">{t("payments.settings.legal")}</Alert>
      <Card><CardBody>
        <PaymentSettingsForm initial={{
          exists: !!s, invoice_prefix: s?.invoice_prefix ?? "RE-", next_invoice_number: s?.next_invoice_number ?? 1, tax_mode: s?.tax_mode ?? "standard",
          tax_rate: String((s?.tax_rate_bps ?? 1900) / 100).replace(".", ","), tax_number: s?.tax_number ?? "", payment_terms_days: s?.payment_terms_days ?? 14,
          account_holder: s?.account_holder ?? "", iban: s?.iban ?? "", bic: s?.bic ?? "", bank_name: s?.bank_name ?? "", invoice_footer: s?.invoice_footer ?? "",
        }} />
      </CardBody></Card>
      <Card>
        <CardHeader title={t("payments.settings.connect")} description={t("payments.settings.connectText")} />
        <CardBody className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Badge tone={connectState === "ready" ? "success" : connectState === "pending" ? "warning" : "neutral"}>{t(`payments.settings.connectStatus.${connectState}`)}</Badge>
            {account && <span className="text-fg-3">{t("payments.settings.connectAccount", { id: account.stripe_account_id })}</span>}
          </div>
          {!cfg.enabled && <Alert tone="info">{t("payments.settings.connectDisabled")}</Alert>}
          <ConnectPanel enabled={cfg.enabled} hasAccount={!!account} />
        </CardBody>
      </Card>
    </div>
  );
}
