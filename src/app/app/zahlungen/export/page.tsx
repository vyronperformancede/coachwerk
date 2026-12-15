import { getT } from "@/i18n/server";
import { requirePermission } from "@/server/auth";
import { loadOrgTz } from "@/server/calendar";
import { loadDatevSettings } from "@/server/invoice-export";
import { dayInTz } from "@/lib/calendar";
import { requestTime } from "@/lib/time";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { DatevSettingsForm, InvoiceExportForm } from "@/components/payments/invoice-export";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("invoiceExport");

export default async function InvoiceExportPage({ searchParams }: PageProps<"/app/zahlungen/export">) {
  const { membership, permissions } = await requirePermission("payments.view");
  const { t } = await getT();
  const sp = await searchParams;
  const [s, tz] = await Promise.all([loadDatevSettings(membership.organizationId), loadOrgTz(membership.organizationId)]);
  const today = dayInTz(new Date(requestTime()), tz);
  // Vormonat als Vorauswahl (typischer Monatsabschluss)
  const [y, m] = today.slice(0, 7).split("-").map(Number);
  const prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
  const years = Array.from({ length: 6 }, (_, i) => y - i);
  const canManage = permissions.has("payments.manage");
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t("bizTools.datev.title")} description={t("bizTools.datev.subtitle")} />
      {sp.fehlt === "datev" && <Alert tone="warning">{t("bizTools.datev.needsNumbers")}</Alert>}
      <Card>
        <CardHeader title={t("bizTools.datev.exportTitle")} description={t("bizTools.datev.exportText")} />
        <CardBody><InvoiceExportForm defaultMonth={prev} years={years} datevReady={Boolean(s.consultantNumber && s.clientNumber)} /></CardBody>
      </Card>
      <Card id="datev">
        <CardHeader title={t("bizTools.datev.settingsTitle")} description={t("bizTools.datev.settingsText")} />
        <CardBody>
          <DatevSettingsForm canManage={canManage} initial={{
            consultant: s.consultantNumber ? String(s.consultantNumber) : "", client: s.clientNumber ? String(s.clientNumber) : "", chart: s.chart,
            accountLength: s.accountLength, fiscalYearStart: s.fiscalYearStart,
            revenue: s.custom.revenue ? String(s.custom.revenue) : "", debtor: s.custom.debtor ? String(s.custom.debtor) : "",
            bank: s.custom.bank ? String(s.custom.bank) : "", stripe: s.custom.stripe ? String(s.custom.stripe) : "",
            defaults: { revenue: s.accounts.revenue, debtor: s.accounts.debtor, bank: s.accounts.bank, stripe: s.accounts.stripe },
          }} />
        </CardBody>
      </Card>
      <p className="text-xs text-fg-3">{t("bizTools.datev.disclaimer")}</p>
    </div>
  );
}
