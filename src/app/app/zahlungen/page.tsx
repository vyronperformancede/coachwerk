import Link from "next/link";
import { FileDown, Plus, Settings, Wallet } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate, formatMoney } from "@/i18n/format";
import { requirePermission } from "@/server/auth";
import { isOverdue, loadPaymentStats, loadPayments, type PaymentStatus } from "@/server/payments";
import { loadOrgTz } from "@/server/calendar";
import { dayInTz } from "@/lib/calendar";
import { requestTime } from "@/lib/time";
import { Card } from "@/components/ui/card";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { EmptyState, PageHeader, StatCard } from "@/components/ui/feedback";
import { PaymentStatusBadge } from "@/components/payments/payment-status";
import { pageMetadata } from "@/lib/page-meta";
import { loadRecentBookings } from "@/server/package-booking-coach";

export const generateMetadata = () => pageMetadata("payments");

const FILTERS: Record<string, { statuses?: PaymentStatus[]; overdue?: boolean }> = {
  offen: { statuses: ["open", "failed"] }, ueberfaellig: { statuses: ["open"], overdue: true }, bezahlt: { statuses: ["paid", "partially_refunded", "refunded"] }, alle: {},
};

export default async function PaymentsPage({ searchParams }: PageProps<"/app/zahlungen">) {
  const { membership, permissions } = await requirePermission("payments.view");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const filter = typeof sp.filter === "string" && sp.filter in FILTERS ? sp.filter : "offen";
  const tz = await loadOrgTz(membership.organizationId);
  const today = dayInTz(new Date(requestTime()), tz);
  const monthStart = `${today.slice(0, 7)}-01`;
  const f = FILTERS[filter];
  const [payments, stats, bookings] = await Promise.all([
    loadPayments({ statuses: f.statuses, overdueBefore: f.overdue ? today : undefined }), loadPaymentStats(membership.organizationId, monthStart, today),
    loadRecentBookings(),
  ]);
  const canManage = permissions.has("payments.manage");
  return (
    <>
      <PageHeader title={t("payments.title")} description={t("payments.subtitle")} actions={(
        <>
          <ButtonLink href="/app/zahlungen/export" variant="secondary"><FileDown className="size-4" aria-hidden />{t("bizTools.datev.link")}</ButtonLink>
          {canManage && <>
          <ButtonLink href="/app/zahlungen/einstellungen" variant="secondary"><Settings className="size-4" aria-hidden />{t("payments.settingsLink")}</ButtonLink>
          <ButtonLink href="/app/zahlungen/neu"><Plus className="size-4" aria-hidden />{t("payments.newPayment")}</ButtonLink>
          </>}
        </>
      )} />
      {stats && (
        <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label={t("payments.stats.open")} value={formatMoney(stats.openCents, locale)} hint={String(stats.openCount)} />
          <StatCard label={t("payments.stats.overdue")} value={formatMoney(stats.overdueCents, locale)} hint={String(stats.overdueCount)} />
          <StatCard label={t("payments.stats.failed")} value={String(stats.failedCount)} />
          <StatCard label={t("payments.stats.paidMonth")} value={formatMoney(stats.paidCents, locale)} />
        </div>
      )}
      <nav className="mb-4 flex flex-wrap gap-2" aria-label={t("payments.title")}>
        {Object.keys(FILTERS).map((k) => (
          <Link key={k} href={`/app/zahlungen?filter=${k}`} aria-current={k === filter ? "page" : undefined}
            className={buttonClasses(k === filter ? "primary" : "secondary", "sm")}>{t(`payments.filters.${k}` as "payments.filters.offen")}</Link>
        ))}
      </nav>
      <Card>
        {payments.length === 0 ? (
          filter === "alle"
            ? <EmptyState icon={<Wallet className="size-5" />} title={t("payments.empty")} text={t("payments.emptyText")} />
            : <p className="p-4 text-sm text-fg-2">{t("payments.none")}</p>
        ) : (
          <ul className="divide-y divide-line">
            {payments.map((p) => (
              <li key={p.id}>
                <Link href={`/app/zahlungen/${p.id}`} className="flex min-h-14 flex-wrap items-center gap-3 px-4 py-3 hover:bg-surface-2">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{p.clients?.first_name} {p.clients?.last_name}</span>
                    <span className="block text-xs text-fg-3">{p.description}{p.invoice_number ? ` · ${p.invoice_number}` : ""}{p.due_date ? ` · ${t("payments.dueOn", { date: formatDate(p.due_date, locale) })}` : ""}</span>
                  </span>
                  <span className="text-sm tabular-nums">{formatMoney(p.amount_cents, locale, p.currency)}</span>
                  <PaymentStatusBadge status={p.status} overdue={isOverdue(p, today)} t={t} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {bookings.length > 0 && (
        <section aria-labelledby="online-bookings" className="mt-8 space-y-3">
          <h2 id="online-bookings" className="text-lg font-semibold">{t("packageBooking.coach.listTitle")}</h2>
          <p className="text-sm text-fg-2">{t("packageBooking.coach.listHint")}</p>
          <Card>
            <ul className="divide-y divide-line">
              {bookings.map((b) => (
                <li key={b.id} className="flex min-h-14 flex-wrap items-center gap-3 px-4 py-3">
                  <span className="min-w-0 flex-1">
                    {b.client_id
                      ? <Link href={`/app/kunden/${b.client_id}`} className="block text-sm font-medium hover:underline">{b.first_name} {b.last_name}</Link>
                      : <span className="block text-sm font-medium">{b.first_name} {b.last_name}</span>}
                    <span className="block break-all text-xs text-fg-3">
                      {b.package_name} · {formatDate(b.created_at.slice(0, 10), locale)}{b.early_start_requested ? ` · ${t("packageBooking.coach.earlyStart")}` : ""}
                    </span>
                  </span>
                  <span className="text-sm tabular-nums">{formatMoney(b.amount_cents, locale, b.currency)}</span>
                  <span className={b.status === "provisioned" ? "text-xs text-success" : "text-xs text-danger"}>{t(`packageBooking.coach.status.${b.status}` as "packageBooking.coach.status.provisioned")}</span>
                  {b.contract_id && <Link href={`/app/vertraege/${b.contract_id}`} className="text-xs text-gold hover:underline">{t("packageBooking.coach.contract")}</Link>}
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}
    </>
  );
}
