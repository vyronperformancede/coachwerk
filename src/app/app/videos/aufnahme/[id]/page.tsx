import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { formatDateTime } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { signedMediaUrl } from "@/server/media";
import { Card, CardBody } from "@/components/ui/card";
import { Alert, Badge, PageHeader } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { formatTime } from "@/lib/video";
import { DeleteRecordingButton } from "./delete-button";
import { sendRecordingAction } from "@/app/app/videos/actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("screenRecording");

const contextHref = (type: string | null, id: string | null, clientId: string) =>
  type === "checkin" ? `/app/check-ins/${id}` : type === "program" ? `/app/training/${id}` : type === "nutrition_plan" ? `/app/ernaehrung/${id}` : `/app/kunden/${clientId}`;

export default async function RecordingPage({ params }: PageProps<"/app/videos/aufnahme/[id]">) {
  await requireStaff();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data: r } = await supabase.from("screen_recordings")
    .select("id, title, message, status, sent_at, seen_at, duration_s, context_type, context_id, client_id, file_id, clients(first_name, last_name)").eq("id", id).maybeSingle();
  if (!r) notFound();
  const url = await signedMediaUrl(r.file_id);
  const c = r.clients as { first_name: string; last_name: string | null } | null;
  return (
    <>
      <Link href="/app/videos?tab=aufnahmen" className="mb-2 inline-block text-sm text-fg-2 hover:text-fg">← {t("videos.title")}</Link>
      <PageHeader title={r.title} description={c ? `${c.first_name} ${c.last_name ?? ""}`.trim() : undefined}
        actions={<Badge tone={r.status === "sent" ? "success" : "neutral"}>{r.status === "sent" ? (r.seen_at ? t("videos.seen") : t("videos.sent")) : t("videos.draft")}</Badge>} />
      <div className="grid max-w-5xl gap-6 lg:grid-cols-[1fr_300px]">
        <Card><CardBody className="space-y-3">
          {url ? <video src={url} controls playsInline preload="metadata" className="w-full rounded-lg bg-black" data-testid="recording-video" /> : <Alert tone="danger">{t("videoAnalysis.errors.video")}</Alert>}
          {r.message && <p className="whitespace-pre-line text-sm text-fg-2">{r.message}</p>}
        </CardBody></Card>
        <Card><CardBody className="space-y-3 text-sm">
          {r.duration_s && <p>{t("recorder.duration")}: <span className="tabular-nums">{formatTime(r.duration_s).split(".")[0]}</span></p>}
          {r.context_type && <p><Link className="text-gold hover:underline" href={contextHref(r.context_type, r.context_id, r.client_id)}>{t(`recorder.contextTypes.${r.context_type}` as MessageKey)}</Link></p>}
          {r.sent_at && <p className="text-fg-3">{t("recorder.sentAt", { date: formatDateTime(r.sent_at, locale) })}</p>}
          {r.status === "draft" && (
            <>
              <p className="text-fg-2">{t("recorder.sendHint")}</p>
              <form action={sendRecordingAction}><input type="hidden" name="id" value={r.id} /><Button type="submit">{t("recorder.send")}</Button></form>
            </>
          )}
          <DeleteRecordingButton id={r.id} />
        </CardBody></Card>
      </div>
    </>
  );
}
