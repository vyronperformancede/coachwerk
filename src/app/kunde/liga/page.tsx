import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { pageMetadata } from "@/lib/page-meta";
import { PageHeader } from "@/components/ui/feedback";
import { LeagueView, type LeagueBoard } from "./league-view";

export const generateMetadata = () => pageMetadata("league");

/** Wochen-Liga für Kunden (unter den Kunden des Coaches) und Selbst-Tracker (offene Liga). */
export default async function LeaguePage() {
  const { membership } = await requireClient();
  const { t } = await getT();
  const supabase = await createClient();
  const { data } = await supabase.rpc("league_board");
  const board = (data ?? { joined: false, last: null }) as unknown as LeagueBoard;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());
  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-20 lg:pb-0">
      <PageHeader title={t("together.league.title")}
        description={`${t("together.league.lead")} ${t(membership.kind === "personal" ? "together.league.leadSelf" : "together.league.leadCoach")}`} />
      <LeagueView board={board} today={today} />
    </div>
  );
}
