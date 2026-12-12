import Link from "next/link";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { requireClient } from "@/server/auth";
import { loadContracts, priceLabel } from "@/server/contracts";
import { Card } from "@/components/ui/card";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { ContractStatusBadge } from "@/components/contracts/contract-status";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("coachingContract");

export default async function ClientContractsPage() {
  const { clientId } = await requireClient();
  const { t, locale } = await getT();
  const contracts = (await loadContracts({ clientId })).filter((c) => c.status !== "draft");
  const pending = contracts.find((c) => c.status === "pending");
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title={t("contracts.clientTitle")} description={t("contracts.clientSubtitle")} />
      {pending && <Alert tone="warning"><Link href={`/kunde/vertrag/${pending.id}`} className="underline">{t("contracts.client.pending")}</Link></Alert>}
      <Card>
        {contracts.length === 0 ? <p className="p-4 text-sm text-fg-2">{t("contracts.client.noContracts")}</p> : (
          <ul className="divide-y divide-line">
            {contracts.map((c) => (
              <li key={c.id}>
                <Link href={`/kunde/vertrag/${c.id}`} className="flex min-h-14 flex-wrap items-center gap-3 px-4 py-3 hover:bg-surface-2">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{c.title}</span>
                    <span className="block text-xs text-fg-3">{priceLabel(c, t, locale)} · {formatDate(c.start_date, locale)} – {c.end_date ? formatDate(c.end_date, locale) : t("contracts.unlimited")}</span>
                  </span>
                  <ContractStatusBadge status={c.status} t={t} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
