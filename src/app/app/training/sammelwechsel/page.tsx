import Link from "next/link";
import { ArrowLeft, Repeat } from "lucide-react";
import { getT } from "@/i18n/server";
import { requireStaff } from "@/server/auth";
import { loadBulkPlanData, type PlanKind } from "@/server/bulk-plan";
import { isoDateInTz } from "@/server/training";
import { pageMetadata } from "@/lib/page-meta";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { cn } from "@/components/ui/cn";
import { BulkPlanForm } from "./bulk-form";

export const generateMetadata = () => pageMetadata("bulkPlanChange");

export default async function BulkPlanChangePage({ searchParams }: { searchParams: Promise<{ art?: string }> }) {
  const { art } = await searchParams;
  const kind: PlanKind = art === "ernaehrung" ? "nutrition" : "training";
  const { permissions } = await requireStaff();
  const { t, locale } = await getT();
  const perm = kind === "training" ? "training.manage" : "nutrition.manage";
  if (!permissions.has(perm)) return <EmptyState title={t("errors.forbidden")} />;
  const { sources, targets } = await loadBulkPlanData(kind);
  return (
    <div className="space-y-4">
      <Link href={kind === "training" ? "/app/training" : "/app/ernaehrung"} className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-3 hover:text-fg">
        <ArrowLeft className="size-4" aria-hidden />{kind === "training" ? t("training.title") : t("nutrition.title")}
      </Link>
      <PageHeader title={t("coachS3.bulk.title")} description={t("coachS3.bulk.lead")} />
      <nav className="flex gap-1 border-b border-line" aria-label={t("coachS3.bulk.title")}>
        {(["training", "nutrition"] as const).map((k) => (
          <Link key={k} href={`/app/training/sammelwechsel${k === "nutrition" ? "?art=ernaehrung" : ""}`} aria-current={kind === k ? "page" : undefined}
            className={cn("min-h-11 whitespace-nowrap border-b-2 px-4 py-3 text-sm", kind === k ? "border-gold text-fg" : "border-transparent text-fg-3 hover:text-fg")}>
            {t(`coachS3.bulk.${k}`)}
          </Link>
        ))}
      </nav>
      {!sources.length
        ? <EmptyState icon={<Repeat className="size-6" aria-hidden />} title={t("coachS3.bulk.empty")} />
        : <BulkPlanForm key={kind} kind={kind} sources={sources} targets={targets} today={isoDateInTz(new Date())} locale={locale} />}
    </div>
  );
}
