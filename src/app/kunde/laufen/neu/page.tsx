import Link from "next/link";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { loadRunningOverview } from "@/server/running";
import { isoDateInTz } from "@/lib/training-schedule";
import { requestTime } from "@/lib/time";
import { PageHeader } from "@/components/ui/feedback";
import { RunLogForm } from "@/components/running/run-log-form";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("run");

export default async function NewRunPage({ searchParams }: PageProps<"/kunde/laufen/neu">) {
  const { clientId } = await requireClient();
  const sp = await searchParams;
  const { t } = await getT();
  const today = isoDateInTz(new Date(requestTime()));
  const overview = await loadRunningOverview(await createClient(), clientId, today);
  const plan = overview.plan;
  const doneKeys = plan ? [...plan.statuses.entries()].filter(([, s]) => s.done).map(([k]) => k) : [];
  const session = typeof sp.einheit === "string" && /^\d{1,2}-\d$/.test(sp.einheit) ? sp.einheit : null;
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link href="/kunde/laufen" className="text-sm text-fg-2 hover:text-fg">← {t("running.back")}</Link>
      <PageHeader title={t("running.form.title")} />
      <RunLogForm today={today} sessions={plan?.sessions ?? []} doneKeys={doneKeys} race={plan?.plan.race ?? null} defaultSession={session} startWithGpx={sp.gpx === "1"} />
    </div>
  );
}
