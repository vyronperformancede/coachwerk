import Link from "next/link";
import { FileSignature, Package, Plus, ScrollText } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { requirePermission } from "@/server/auth";
import { loadContracts, priceLabel, type ContractStatus } from "@/server/contracts";
import { loadOrgTz } from "@/server/calendar";
import { addDaysIso, dayInTz } from "@/lib/calendar";
import { requestTime } from "@/lib/time";
import { Card } from "@/components/ui/card";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { Alert, EmptyState, PageHeader } from "@/components/ui/feedback";
import { ContractStatusBadge } from "@/components/contracts/contract-status";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("contracts");

const FILTERS: Record<string, ContractStatus[]> = { offen: ["draft", "pending"], laufend: ["active", "cancelled"], archiv: ["ended", "void"] };

export default async function ContractsPage({ searchParams }: PageProps<"/app/vertraege">) {
  const { membership } = await requirePermission("contracts.manage");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const filter = typeof sp.filter === "string" && sp.filter in FILTERS ? sp.filter : "laufend";
  const [contracts, all, tz] = await Promise.all([
    loadContracts({ statuses: FILTERS[filter] }), loadContracts({ statuses: ["active", "cancelled"] }), loadOrgTz(membership.organizationId),
  ]);
  const today = dayInTz(new Date(requestTime()), tz);
  const soon = addDaysIso(today, 30);
  const ending = all.filter((c) => { const end = c.status === "cancelled" ? c.cancel_effective_date : c.end_date; return end && end >= today && end <= soon; });
  return (
    <>
      <PageHeader title={t("contracts.title")} description={t("contracts.subtitle")} actions={
        <>
          <ButtonLink href="/app/vertraege/pakete" variant="secondary"><Package className="size-4" aria-hidden />{t("contracts.packagesLink")}</ButtonLink>
          <ButtonLink href="/app/vertraege/vorlagen" variant="secondary"><ScrollText className="size-4" aria-hidden />{t("contracts.templatesLink")}</ButtonLink>
          <ButtonLink href="/app/vertraege/neu"><Plus className="size-4" aria-hidden />{t("contracts.newContract")}</ButtonLink>
        </>
      } />
      <Alert tone="warning" className="mb-4">{t("contracts.legalDraft")}</Alert>
      {ending.length > 0 && (
        <Card className="mb-4 p-4">
          <h2 className="mb-2 text-sm font-semibold">{t("contracts.endingSoon")}</h2>
          <ul className="flex flex-wrap gap-2">
            {ending.map((c) => (
              <li key={c.id}><Link href={`/app/vertraege/${c.id}`} className="inline-flex items-center gap-2 rounded-full border border-gold/40 px-3 py-1 text-sm hover:bg-gold/10">
                {c.clients?.first_name} {c.clients?.last_name}<span className="text-xs text-fg-3">{formatDate((c.status === "cancelled" ? c.cancel_effective_date : c.end_date)!, locale)}</span>
              </Link></li>
            ))}
          </ul>
        </Card>
      )}
      <div className="mb-3 flex flex-wrap gap-1" role="group">
        {(["offen", "laufend", "archiv"] as const).map((f) => (
          <Link key={f} href={`/app/vertraege?filter=${f}`} aria-current={filter === f ? "page" : undefined} className={buttonClasses(filter === f ? "secondary" : "ghost", "sm")}>
            {t(`contracts.filters.${f === "offen" ? "open" : f === "laufend" ? "active" : "ended"}`)}
          </Link>
        ))}
      </div>
      <Card>
        {contracts.length === 0 ? (
          <EmptyState icon={<FileSignature className="size-6" />} title={filter === "laufend" && all.length === 0 ? t("contracts.empty") : t("contracts.none")}
            text={filter === "laufend" && all.length === 0 ? t("contracts.emptyText") : undefined} />
        ) : (
          <ul className="divide-y divide-line">
            {contracts.map((c) => (
              <li key={c.id}>
                <Link href={`/app/vertraege/${c.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-surface-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{c.clients?.first_name} {c.clients?.last_name} · {c.title}</span>
                    <span className="block truncate text-xs text-fg-3">
                      {priceLabel(c, t, locale)} · {formatDate(c.start_date, locale)} – {c.end_date ? formatDate(c.end_date, locale) : t("contracts.unlimited")}
                    </span>
                  </span>
                  <ContractStatusBadge status={c.status} t={t} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
