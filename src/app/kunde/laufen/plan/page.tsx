import Link from "next/link";
import { getT } from "@/i18n/server";
import { requireClient } from "@/server/auth";
import { isoDateInTz } from "@/lib/training-schedule";
import { requestTime } from "@/lib/time";
import { PageHeader } from "@/components/ui/feedback";
import { RunningPlanView } from "@/components/running/views";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("runningPlan");

export default async function RunningPlanPage({ searchParams }: PageProps<"/kunde/laufen/plan">) {
  const { clientId } = await requireClient();
  const sp = await searchParams;
  const { t } = await getT();
  const today = isoDateInTz(new Date(requestTime()));
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/kunde/laufen" className="text-sm text-fg-2 hover:text-fg">← {t("running.back")}</Link>
      <PageHeader title={t("running.plan.title")} />
      <RunningPlanView clientId={clientId} mode="client" basePath="/kunde/laufen" today={today} edit={sp.bearbeiten === "1"} />
    </div>
  );
}
