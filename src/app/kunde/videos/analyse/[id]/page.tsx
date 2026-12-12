import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { loadAnnotations, signedMediaUrl } from "@/server/media";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { VideoAnalyzer } from "@/components/video/analyzer";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("videoAnalysis");

export default async function ClientAnalysisPage({ params }: PageProps<"/kunde/videos/analyse/[id]">) {
  const { clientId } = await requireClient();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { t } = await getT();
  const supabase = await createClient();
  const { data: a } = await supabase.from("video_analyses").select("id, title, summary, seen_at, video_file_id, compare_file_id").eq("id", id).eq("client_id", clientId).eq("status", "shared").maybeSingle();
  if (!a) notFound();
  if (!a.seen_at) await supabase.from("video_analyses").update({ seen_at: new Date().toISOString() }).eq("id", id);
  const [mainUrl, compareUrl, annotations] = await Promise.all([signedMediaUrl(a.video_file_id), signedMediaUrl(a.compare_file_id), loadAnnotations(id)]);
  return (
    <>
      <PageHeader title={a.title} actions={<Link href="/kunde/videos" className="text-sm text-fg-2 hover:text-fg">{t("common.back")}</Link>} />
      <div className="space-y-4">
        {a.summary && <Card><CardHeader title={t("videoAnalysis.summary")} /><CardBody><p className="whitespace-pre-line text-sm">{a.summary}</p></CardBody></Card>}
        {mainUrl ? <VideoAnalyzer analysisId={a.id} mainUrl={mainUrl} compareUrl={compareUrl} initial={annotations} canEdit={false} clientId={clientId} />
          : <Alert tone="danger">{t("videoAnalysis.errors.video")}</Alert>}
        <p className="text-xs text-fg-3">{t("videoAnalysis.disclaimer")}</p>
      </div>
    </>
  );
}
