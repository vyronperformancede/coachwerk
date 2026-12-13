import { Medal, Share2, Sparkles } from "lucide-react";
import { getT } from "@/i18n/server";
import { requireClient } from "@/server/auth";
import { PageHeader } from "@/components/ui/feedback";
import { ButtonLink } from "@/components/ui/button";
import { loadOrgFeatures } from "@/server/billing";
import { ProgressView } from "@/components/progress/progress-view";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("progress");

export default async function MyProgressPage({ searchParams }: PageProps<"/kunde/fortschritt">) {
  const { clientId, membership } = await requireClient();
  const sp = await searchParams;
  const { t } = await getT();
  const features = await loadOrgFeatures(membership.organizationId);
  return (
    <>
      <PageHeader title={t("progress.title")} description={t("progress.subtitle")}
        actions={
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/kunde/fortschritt/teilen"><Share2 className="size-4" aria-hidden /> {t("progress.share.action")}</ButtonLink>
            <ButtonLink href="/kunde/jahresrueckblick" variant="secondary"><Sparkles className="size-4" aria-hidden /> {t("loyalty.yearReview.action")}</ButtonLink>
            <ButtonLink href="/kunde/erfolge" variant="secondary"><Medal className="size-4" aria-hidden /> {t("achievements.title")}</ButtonLink>
            {features.has("reports") && <ButtonLink href="/kunde/bericht" variant="secondary">{t("reports.client.ownTitle")}</ButtonLink>}
          </div>
        } />
      <ProgressView clientId={clientId} orgId={membership.organizationId} mode="client" basePath="/kunde/fortschritt" reportPath="/kunde/fortschritt/bericht"
        params={{ metric: sp.metric as string | undefined, range: sp.range as string | undefined, gran: sp.gran as string | undefined }} canEdit canDefine={false}
        photosLocked={membership.kind === "personal" && !features.has("progress_photos")} />
    </>
  );
}
