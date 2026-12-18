import { getT } from "@/i18n/server";
import { requireClient } from "@/server/auth";
import { PageHeader } from "@/components/ui/feedback";
import { pageMetadata } from "@/lib/page-meta";
import { MobilityPlayer } from "./player";

export const generateMetadata = () => pageMetadata("mobility");

export default async function MobilityPage({ searchParams }: PageProps<"/kunde/training/mobility">) {
  await requireClient();
  const { t } = await getT();
  const sp = await searchParams;
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title={t("mobility.title")} description={t("mobility.lead")} />
      <MobilityPlayer initial={typeof sp.routine === "string" ? sp.routine : undefined} />
    </div>
  );
}
