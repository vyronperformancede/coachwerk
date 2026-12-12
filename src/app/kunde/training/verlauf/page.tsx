import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { formatDuration } from "@/lib/workout/tracker-model";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("trainingHistory");

export default async function HistoryPage() {
  const { clientId } = await requireClient();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data: sessions } = await supabase
    .from("workout_sessions")
    .select("id, title, started_at, finished_at, paused_seconds, perceived_exertion")
    .eq("client_id", clientId)
    .eq("status", "completed")
    .order("finished_at", { ascending: false })
    .limit(100);
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href="/kunde/training" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-3 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("workout.title")}</Link>
      <h1 className="text-2xl font-semibold tracking-tight">{t("workout.history")}</h1>
      {!sessions?.length ? <EmptyState title={t("workout.noHistory")} /> : (
        <Card>
          <ul className="divide-y divide-line">
            {sessions.map((s) => {
              const secs = s.finished_at ? Math.max(0, Math.floor((Date.parse(s.finished_at) - Date.parse(s.started_at)) / 1000) - s.paused_seconds) : 0;
              return (
                <li key={s.id}>
                  <Link href={`/kunde/training/verlauf/${s.id}`} className="flex min-h-14 items-center justify-between gap-3 px-4 hover:bg-surface-2">
                    <span>
                      <span className="block font-medium">{s.title}</span>
                      <span className="block text-xs text-fg-3">{s.finished_at && formatDateTime(s.finished_at, locale)}</span>
                    </span>
                    <span className="text-sm tabular-nums text-fg-2">{formatDuration(secs)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
