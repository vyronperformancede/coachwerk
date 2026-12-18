import { getT } from "@/i18n/server";
import { requireClient } from "@/server/auth";
import { PageHeader } from "@/components/ui/feedback";
import { pageMetadata } from "@/lib/page-meta";
import { RaceCalculator } from "./race-calc";

export const generateMetadata = () => pageMetadata("raceCalc");

export default async function RacePage() {
  await requireClient();
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title={t("race.title")} description={t("race.lead")} />
      <RaceCalculator />
    </div>
  );
}
