import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { formatMoney, formatNumber } from "@/i18n/format";
import { loadAffiliateOverview } from "@/server/admin-growth";
import { Card, CardBody } from "@/components/ui/card";
import { Alert, Badge, EmptyState, PageHeader, StatCard } from "@/components/ui/feedback";

/** Partner-Bereich: eigene Gutscheincodes mit Einlösungen und Provision je Monat (nur Zahlen, keine Kundendaten). */
export async function PartnerArea() {
  const { t, locale } = await getT();
  const data = await loadAffiliateOverview();
  if (!data) notFound();
  const money = (c: number) => formatMoney(c, locale);
  const thisMonth = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit" }).format(new Date()).slice(0, 7);
  const paid = new Map(data.payouts.map((p) => [p.month, p.amountCents]));
  const earned = data.months.reduce((s, m) => s + m.commissionCents, 0);
  const paidTotal = data.payouts.reduce((s, p) => s + p.amountCents, 0);
  const open = data.months.filter((m) => m.month < thisMonth && !paid.has(m.month)).reduce((s, m) => s + m.commissionCents, 0);
  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-20 lg:pb-0">
      <PageHeader title={t("adminGrowth.partner.title")} description={t("adminGrowth.partner.lead")} />
      <section className="grid gap-3 sm:grid-cols-3">
        <StatCard label={t("adminGrowth.partner.totalEarned")} value={money(earned)} />
        <StatCard label={t("adminGrowth.partner.totalPaid")} value={money(paidTotal)} />
        <StatCard label={t("adminGrowth.partner.totalOpen")} value={money(open)} />
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold">{t("adminGrowth.partner.codes")}</h2>
        <ul className="grid gap-2 sm:grid-cols-2" data-testid="partner-codes">
          {data.codes.map((c) => (
            <li key={c.code}>
              <Card>
                <CardBody className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-mono text-lg font-semibold text-gold">{c.code}</p>
                    {!c.active && <Badge>{t("adminGrowth.partner.inactive")}</Badge>}
                  </div>
                  <p className="text-sm text-fg-2">
                    {t("adminGrowth.partner.redemptions", { count: formatNumber(c.redemptions, locale) })} · {t("adminGrowth.partner.paying", { count: formatNumber(c.paying, locale) })}
                  </p>
                  {c.commissionPct != null && <p className="text-xs text-fg-3">{t("adminGrowth.partner.commission", { pct: formatNumber(Number(c.commissionPct), locale, 1).replace(/[.,]0$/, "") })}</p>}
                </CardBody>
              </Card>
            </li>
          ))}
        </ul>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold">{t("adminGrowth.partner.months")}</h2>
        {data.months.length === 0 ? <EmptyState title={t("adminGrowth.partner.emptyMonths")} /> : (
          <Card>
            <CardBody className="overflow-x-auto p-0">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-fg-3">
                  <tr><th className="px-4 py-2">{t("adminGrowth.partner.month")}</th><th className="px-4 py-2 text-right">{t("adminGrowth.partner.revenue")}</th><th className="px-4 py-2 text-right">{t("adminGrowth.partner.commissionCol")}</th><th className="px-4 py-2">{t("adminGrowth.partner.state")}</th></tr>
                </thead>
                <tbody>
                  {data.months.map((m) => (
                    <tr key={m.month} className="border-t border-line">
                      <td className="px-4 py-2">{m.month}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{money(m.revenueCents)}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{money(m.commissionCents)}</td>
                      <td className="px-4 py-2">
                        {paid.has(m.month) ? <Badge tone="success">{t("adminGrowth.partner.paid")}</Badge>
                          : m.month >= thisMonth ? <Badge>{t("adminGrowth.partner.running")}</Badge>
                          : <Badge tone="warning">{t("adminGrowth.partner.open")}</Badge>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardBody>
          </Card>
        )}
      </section>
      <Alert>{t("adminGrowth.partner.note")} {t("adminGrowth.partner.privacy")}</Alert>
    </div>
  );
}
