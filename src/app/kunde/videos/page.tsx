import Link from "next/link";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { formatDate } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge, PageHeader } from "@/components/ui/feedback";
import { RequestAnalysisForm } from "@/components/video/upload-forms";
import { withdrawRequestAction } from "./actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("videos");

export default async function ClientVideosPage() {
  const { clientId } = await requireClient();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const [{ data: recordings }, { data: analyses }] = await Promise.all([
    supabase.from("screen_recordings").select("id, title, sent_at, seen_at").eq("client_id", clientId).eq("status", "sent").order("sent_at", { ascending: false }).limit(100),
    supabase.from("video_analyses").select("id, title, status, shared_at, seen_at, created_at").eq("client_id", clientId).order("created_at", { ascending: false }).limit(100),
  ]);
  const shared = (analyses ?? []).filter((a) => a.status === "shared");
  const pending = (analyses ?? []).filter((a) => a.status !== "shared");
  return (
    <>
      <PageHeader title={t("clientVideos.title")} description={t("clientVideos.subtitle")} />
      <div className="space-y-6">
        <Card><CardHeader title={t("clientVideos.fromCoach")} />
          {!recordings?.length && !shared.length ? <CardBody><p className="text-sm text-fg-3">{t("clientVideos.empty")}</p></CardBody> : (
            <ul className="divide-y divide-line" data-testid="client-video-list">
              {shared.map((a) => (
                <li key={a.id}><Link href={`/kunde/videos/analyse/${a.id}`} className="flex min-h-14 items-center justify-between gap-3 px-4 py-3 hover:bg-surface-2">
                  <span><span className="block font-medium">{a.title}</span><span className="text-sm text-fg-3">{t("clientVideos.analysis")} · {formatDate(a.shared_at ?? a.created_at, locale)}</span></span>
                  {!a.seen_at && <Badge tone="gold">{t("clientVideos.new")}</Badge>}
                </Link></li>
              ))}
              {(recordings ?? []).map((r) => (
                <li key={r.id}><Link href={`/kunde/videos/${r.id}`} className="flex min-h-14 items-center justify-between gap-3 px-4 py-3 hover:bg-surface-2">
                  <span><span className="block font-medium">{r.title}</span><span className="text-sm text-fg-3">{t("clientVideos.recording")} · {formatDate(r.sent_at!, locale)}</span></span>
                  {!r.seen_at && <Badge tone="gold">{t("clientVideos.new")}</Badge>}
                </Link></li>
              ))}
            </ul>
          )}
        </Card>
        <Card><CardHeader title={t("clientVideos.requestHeading")} description={t("clientVideos.requestHint")} /><CardBody><RequestAnalysisForm /></CardBody></Card>
        {pending.length > 0 && (
          <Card><CardHeader title={t("clientVideos.pending")} />
            <ul className="divide-y divide-line">
              {pending.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <span><span className="block font-medium">{a.title}</span><span className="text-sm text-fg-3">{formatDate(a.created_at, locale)}</span></span>
                  <span className="flex items-center gap-2">
                    <Badge>{t(`clientVideos.status.${a.status}` as MessageKey)}</Badge>
                    {a.status === "requested" && <form action={withdrawRequestAction}><input type="hidden" name="id" value={a.id} /><button type="submit" className="min-h-9 px-2 text-sm text-fg-2 hover:text-danger">{t("clientVideos.withdraw")}</button></form>}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </>
  );
}
