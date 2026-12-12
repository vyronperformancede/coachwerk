import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { signedMediaUrl } from "@/server/media";
import { Card, CardBody } from "@/components/ui/card";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("video");

export default async function ClientRecordingPage({ params }: PageProps<"/kunde/videos/[id]">) {
  const { clientId } = await requireClient();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data: r } = await supabase.from("screen_recordings").select("id, title, message, sent_at, seen_at, file_id").eq("id", id).eq("client_id", clientId).eq("status", "sent").maybeSingle();
  if (!r) notFound();
  if (!r.seen_at) await supabase.from("screen_recordings").update({ seen_at: new Date().toISOString() }).eq("id", id);
  const url = await signedMediaUrl(r.file_id);
  return (
    <>
      <PageHeader title={r.title} description={r.sent_at ? formatDateTime(r.sent_at, locale) : undefined} actions={<Link href="/kunde/videos" className="text-sm text-fg-2 hover:text-fg">{t("common.back")}</Link>} />
      <Card><CardBody className="space-y-3">
        {url ? <video src={url} controls playsInline preload="metadata" className="w-full rounded-lg bg-black" data-testid="recording-video" /> : <Alert tone="danger">{t("videoAnalysis.errors.video")}</Alert>}
        {r.message && <p className="whitespace-pre-line text-sm text-fg-2">{r.message}</p>}
      </CardBody></Card>
    </>
  );
}
