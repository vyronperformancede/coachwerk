import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { requirePermission } from "@/server/auth";
import { loadOrgForContract, loadPackage, loadTemplates } from "@/server/contracts";
import { Card, CardBody } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { ArchivePackageButton, PackageForm } from "@/components/contracts/contract-forms";
import { pageMetadata } from "@/lib/page-meta";
import { bookingReadiness } from "@/server/package-booking-coach";

export const generateMetadata = () => pageMetadata("editPackage");

export default async function PackagePage({ params }: PageProps<"/app/vertraege/pakete/[id]">) {
  const { id } = await params;
  const { membership } = await requirePermission("contracts.manage");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { t } = await getT();
  const [pkg, templates, org, booking] = await Promise.all([loadPackage(id), loadTemplates(), loadOrgForContract(membership.organizationId), bookingReadiness(membership.organizationId, id)]);
  if (!pkg) notFound();
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/app/vertraege/pakete" className="inline-flex items-center gap-1 text-sm text-fg-2 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("contracts.packages.title")}</Link>
      <PageHeader title={pkg.name} actions={!pkg.archived_at ? <ArchivePackageButton id={pkg.id} /> : undefined} />
      <Card><CardBody><PackageForm pkg={pkg} templates={templates} currency={org?.currency ?? "EUR"} booking={booking} /></CardBody></Card>
    </div>
  );
}
