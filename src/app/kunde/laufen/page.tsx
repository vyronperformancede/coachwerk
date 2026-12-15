import { getT } from "@/i18n/server";
import { requireClient } from "@/server/auth";
import { isoDateInTz } from "@/lib/training-schedule";
import { requestTime } from "@/lib/time";
import { PageHeader } from "@/components/ui/feedback";
import { RunningOverviewView } from "@/components/running/views";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("running");

export default async function RunningPage() {
  const { clientId, user } = await requireClient();
  const { t } = await getT();
  const today = isoDateInTz(new Date(requestTime()));
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t("running.title")} description={t("running.subtitle")} />
      <RunningOverviewView clientId={clientId} mode="client" basePath="/kunde/laufen" today={today} userId={user.id} />
    </div>
  );
}
