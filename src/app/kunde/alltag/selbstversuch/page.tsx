import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { isoDateInTz } from "@/server/training";
import { loadDayData } from "@/server/insights";
import { compareExperiment, type ExperimentMetric } from "@/lib/everyday/everyday";
import { pageMetadata } from "@/lib/page-meta";
import { ExperimentList, NewExperiment, type ExperimentRow } from "./experiments";

export const generateMetadata = () => pageMetadata("selfExperiment");

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);

export default async function SelfExperimentPage() {
  const { clientId } = await requireClient();
  const { t } = await getT();
  const today = isoDateInTz(new Date());
  const supabase = await createClient();
  const { data } = await supabase.from("self_experiments").select("id, title, change_text, metric, start_date, days").eq("client_id", clientId).order("start_date", { ascending: false }).limit(20);
  // Zeitraum für alle Versuche: vom frühesten Vergleichsbeginn bis heute (höchstens ein Jahr)
  const earliest = (data ?? []).reduce((m, r) => Math.max(m, daysBetween(r.start_date, today) + r.days + 1), 30);
  const { days, weighIns } = await loadDayData(clientId, today, Math.min(366, earliest));
  const rows: ExperimentRow[] = (data ?? []).map((r) => ({ ...r, metric: r.metric as ExperimentMetric, result: compareExperiment(days, weighIns, r.metric as ExperimentMetric, r.start_date, r.days, today) }));
  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-20 lg:pb-0">
      <Link href="/kunde/alltag" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-3 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("everyday.hub.title")}</Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("everyday.experiment.title")}</h1>
        <p className="mt-1 text-sm text-fg-2">{t("everyday.experiment.lead")}</p>
      </div>
      <ExperimentList rows={rows} />
      <NewExperiment today={today} />
      <p className="text-xs text-fg-3">{t("everyday.experiment.note")}</p>
    </div>
  );
}
