import { Medal, Share2, Sparkles, Clapperboard, Images, Users } from "lucide-react";
import { getT } from "@/i18n/server";
import { requireClient } from "@/server/auth";
import { PageHeader } from "@/components/ui/feedback";
import { ButtonLink } from "@/components/ui/button";
import { loadOrgFeatures } from "@/server/billing";
import { ProgressView } from "@/components/progress/progress-view";
import { pageMetadata } from "@/lib/page-meta";
import { DailyCheckHistory } from "@/components/loyalty/daily-check-history";
import { loadOrgTz } from "@/server/calendar";
import { isoDateInTz } from "@/lib/training-schedule";
import { requestTime } from "@/lib/time";

export const generateMetadata = () => pageMetadata("progress");

export default async function MyProgressPage({ searchParams }: PageProps<"/kunde/fortschritt">) {
  const { clientId, membership } = await requireClient();
  const sp = await searchParams;
  const { t } = await getT();
  const features = await loadOrgFeatures(membership.organizationId);
  const today = isoDateInTz(new Date(requestTime()), await loadOrgTz(membership.organizationId));
  return (
    <>
      <PageHeader title={t("progress.title")} description={t("progress.subtitle")}
        actions={
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/kunde/fortschritt/teilen"><Share2 className="size-4" aria-hidden /> {t("progress.share.action")}</ButtonLink>
            <ButtonLink href="/kunde/fortschritt/familie" variant="secondary"><Users className="size-4" aria-hidden /> {t("sAll.family.cardTitle")}</ButtonLink>
            <ButtonLink href="/kunde/wochenvideo" variant="secondary"><Clapperboard className="size-4" aria-hidden /> {t("weekRecap.action")}</ButtonLink>
            {!(membership.kind === "personal" && !features.has("progress_photos")) && <ButtonLink href="/kunde/fortschritt/zeitraffer" variant="secondary"><Images className="size-4" aria-hidden /> {t("everyday.timelapse.open")}</ButtonLink>}
            <ButtonLink href="/kunde/jahresrueckblick" variant="secondary"><Sparkles className="size-4" aria-hidden /> {t("loyalty.yearReview.action")}</ButtonLink>
            <ButtonLink href="/kunde/erfolge" variant="secondary"><Medal className="size-4" aria-hidden /> {t("achievements.title")}</ButtonLink>
            {features.has("reports") && <ButtonLink href="/kunde/bericht" variant="secondary">{t("reports.client.ownTitle")}</ButtonLink>}
          </div>
        } />
      <ProgressView clientId={clientId} orgId={membership.organizationId} mode="client" basePath="/kunde/fortschritt" reportPath="/kunde/fortschritt/bericht"
        params={{ metric: sp.metric as string | undefined, range: sp.range as string | undefined, gran: sp.gran as string | undefined }} canEdit canDefine={false}
        photosLocked={membership.kind === "personal" && !features.has("progress_photos")} />
      <div className="mt-6"><DailyCheckHistory clientId={clientId} today={today} /></div>
    </>
  );
}
