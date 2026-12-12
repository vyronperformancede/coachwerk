import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { requirePermission } from "@/server/auth";
import { loadOrgForContract, loadPackageUsage, loadPackages, loadTemplates, priceLabel } from "@/server/contracts";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge, PageHeader } from "@/components/ui/feedback";
import { PackageForm } from "@/components/contracts/contract-forms";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("coachingPackages");

export default async function PackagesPage() {
  const { membership } = await requirePermission("contracts.manage");
  const { t, locale } = await getT();
  const [packages, usage, templates, org] = await Promise.all([loadPackages(), loadPackageUsage(), loadTemplates(), loadOrgForContract(membership.organizationId)]);
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/app/vertraege" className="inline-flex items-center gap-1 text-sm text-fg-2 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("contracts.title")}</Link>
      <PageHeader title={t("contracts.packages.title")} description={t("contracts.packages.text")} />
      <Card>
        {packages.length === 0 ? <p className="p-4 text-sm text-fg-2">{t("contracts.packages.empty")}</p> : (
          <ul className="divide-y divide-line">
            {packages.map((p) => (
              <li key={p.id}>
                <Link href={`/app/vertraege/pakete/${p.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-surface-2">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{p.name}</span>
                    <span className="block text-xs text-fg-3">{priceLabel(p, t, locale)} · {p.duration_months ? `${p.duration_months} M.` : t("contracts.unlimited")}</span>
                  </span>
                  {!p.is_active && <Badge>{t("contracts.packages.inactive")}</Badge>}
                  <Badge tone="gold">{t("contracts.packages.clients", { n: usage.get(p.id) ?? 0 })}{p.max_clients ? ` / ${t("contracts.packages.limit", { n: p.max_clients })}` : ""}</Badge>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card>
        <CardHeader title={t("contracts.packages.new")} />
        <CardBody><PackageForm templates={templates} currency={org?.currency ?? "EUR"} /></CardBody>
      </Card>
    </div>
  );
}
