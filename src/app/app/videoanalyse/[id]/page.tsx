import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { formatDateTime } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { loadAnnotations, signedMediaUrl } from "@/server/media";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge, PageHeader } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { VideoAnalyzer } from "@/components/video/analyzer";
import { CompareVideoForm } from "@/components/video/upload-forms";
import { AnalysisMetaForm, DeleteAnalysisButton } from "./forms";
import { setAnalysisStatusAction } from "@/app/app/videos/actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("videoAnalysis");

export default async function AnalysisPage({ params }: PageProps<"/app/videoanalyse/[id]">) {
  await requirePermission("training.manage");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data: a } = await supabase.from("video_analyses")
    .select("id, title, status, summary, client_note, shared_at, seen_at, client_id, video_file_id, compare_file_id, clients(first_name, last_name)").eq("id", id).maybeSingle();
  if (!a) notFound();
  const [mainUrl, compareUrl, annotations] = await Promise.all([signedMediaUrl(a.video_file_id), signedMediaUrl(a.compare_file_id), loadAnnotations(id)]);
  const c = a.clients as { first_name: string; last_name: string | null } | null;
  const name = c ? `${c.first_name} ${c.last_name ?? ""}`.trim() : "–";
  const statusForm = (status: "draft" | "shared", label: string, variant: "primary" | "secondary") => (
    <form action={setAnalysisStatusAction}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="status" value={status} />
      <Button type="submit" size="sm" variant={variant}>{label}</Button></form>
  );
  return (
    <>
      <Link href="/app/videos" className="mb-2 inline-block text-sm text-fg-2 hover:text-fg">← {t("videos.title")}</Link>
      <PageHeader title={a.title} description={<Link href={`/app/kunden/${a.client_id}`} className="hover:text-gold">{name}</Link>}
        actions={<>
          <Badge tone={a.status === "shared" ? "success" : a.status === "requested" ? "warning" : "neutral"}>{t(`videoAnalysis.status.${a.status}` as MessageKey)}</Badge>
          {a.status !== "shared" ? statusForm("shared", t("videoAnalysis.share"), "primary") : statusForm("draft", t("videoAnalysis.unshare"), "secondary")}
        </>} />
      <Alert className="mb-4">{t("videoAnalysis.disclaimer")}</Alert>
      {a.client_note && <Alert className="mb-4" title={t("videoAnalysis.clientNote")}>{a.client_note}</Alert>}
      {a.status === "shared" && a.shared_at && <p className="mb-4 text-sm text-fg-3">{t("videoAnalysis.sharedAt", { date: formatDateTime(a.shared_at, locale) })}{a.seen_at ? ` · ${t("videoAnalysis.seenAt", { date: formatDateTime(a.seen_at, locale) })}` : ""}</p>}
      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <div className="min-w-0">
          {mainUrl ? <VideoAnalyzer analysisId={a.id} mainUrl={mainUrl} compareUrl={compareUrl} initial={annotations} canEdit clientId={a.client_id} />
            : <Alert tone="danger">{t("videoAnalysis.errors.video")}</Alert>}
        </div>
        <div className="space-y-6">
          <Card><CardHeader title={t("videoAnalysis.summary")} /><CardBody><AnalysisMetaForm id={a.id} title={a.title} summary={a.summary} /></CardBody></Card>
          <Card><CardHeader title={t("videoAnalysis.compare")} /><CardBody><CompareVideoForm analysisId={a.id} clientId={a.client_id} hasCompare={!!a.compare_file_id} /></CardBody></Card>
          <Card><CardBody><DeleteAnalysisButton id={a.id} /></CardBody></Card>
        </div>
      </div>
    </>
  );
}
