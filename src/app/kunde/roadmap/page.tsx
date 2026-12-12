import { getT } from "@/i18n/server";
import { requireClient } from "@/server/auth";
import { loadRoadmap } from "@/server/roadmap";
import { loadOrgTz } from "@/server/calendar";
import { isoDateInTz } from "@/lib/training-schedule";
import { requestTime } from "@/lib/time";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { RoadmapList, RoadmapTimeline } from "@/components/roadmap/timeline";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("roadmap");

export default async function ClientRoadmap() {
  const { clientId, membership } = await requireClient();
  const { t } = await getT();
  const today = isoDateInTz(new Date(requestTime()), await loadOrgTz(membership.organizationId));
  const { entries } = await loadRoadmap(clientId, "client");
  return (
    <>
      <PageHeader title={t("roadmap.clientTitle")} description={t("roadmap.clientSubtitle")} />
      <div className="space-y-6">
        <RoadmapTimeline entries={entries} today={today} />
        <Card><RoadmapList entries={entries} /></Card>
      </div>
    </>
  );
}
