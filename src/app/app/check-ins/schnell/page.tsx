import Link from "next/link";
import { ClipboardCheck, Phone } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { loadAnswers, loadCheckin, loadPreviousCheckin } from "@/server/checkins";
import { Card } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { ButtonLink } from "@/components/ui/button";
import { DeltaBadge, formatAnswer } from "@/components/checkins/answers";
import { isoDateInTz } from "@/lib/training-schedule";
import { requestTime } from "@/lib/time";
import { sortByUrgency } from "@/lib/checkins/urgency";
import { pageMetadata } from "@/lib/page-meta";
import { QuickReview } from "./quick-review";

export const generateMetadata = () => pageMetadata("checkinQuick");

export default async function CheckinQuickPage({ searchParams }: PageProps<"/app/check-ins/schnell">) {
  await requirePermission("checkins.manage");
  const sp = await searchParams;
  const { t, locale } = await getT();
  const supabase = await createClient();
  const today = isoDateInTz(new Date(requestTime()));
  const { data: queueRows } = await supabase.from("checkins").select("id, status, due_date, submitted_at, call_requested, needs_followup").eq("status", "submitted").limit(200);
  const queue = sortByUrgency(queueRows ?? [], requestTime(), today);
  const wanted = typeof sp.id === "string" ? sp.id : null;
  const index = Math.max(0, queue.findIndex((c) => c.id === wanted));
  const current = queue[index] ?? null;

  if (!current) {
    return (
      <>
        <PageHeader title={t("coachExtra.quick.title")} description={t("coachExtra.quick.lead")} />
        <EmptyState icon={<ClipboardCheck className="size-6" aria-hidden />} title={t("coachExtra.quick.doneTitle")} text={t("coachExtra.quick.doneText")}
          action={<ButtonLink href="/app/check-ins" variant="secondary">{t("checkins.review.back")}</ButtonLink>} />
      </>
    );
  }
  const checkin = (await loadCheckin(supabase, current.id))!;
  const [{ answers }, previous] = await Promise.all([loadAnswers(supabase, current.id), loadPreviousCheckin(supabase, checkin.client_id, checkin.due_date, current.id)]);
  const client = checkin.clients as { first_name: string; last_name: string } | null;
  const name = client ? `${client.first_name} ${client.last_name}`.trim() : "";
  const prevId = queue[index - 1]?.id ?? null;
  const nextId = queue[index + 1]?.id ?? null;

  return (
    <>
      <Link href="/app/check-ins" className="mb-2 inline-block text-sm text-fg-2 hover:text-fg">← {t("checkins.review.back")}</Link>
      <PageHeader title={t("coachExtra.quick.title")} description={t("coachExtra.quick.lead")} />
      <QuickReview key={current.id} id={current.id} clientId={checkin.client_id} firstName={client?.first_name ?? ""} prevId={prevId} nextId={nextId}
        position={index + 1} total={queue.length} needsFollowup={checkin.needs_followup}>
        <Card data-testid="quick-checkin">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
            <div className="min-w-0">
              <p className="truncate text-lg font-semibold"><Link href={`/app/kunden/${checkin.client_id}`} className="hover:text-gold">{name}</Link></p>
              <p className="text-sm text-fg-3">{checkin.title} · {t("checkins.due", { date: formatDate(checkin.due_date, locale) })}</p>
            </div>
            <span className="flex flex-wrap gap-2">
              {checkin.call_requested && <Badge tone="gold"><Phone className="mr-1 size-3" aria-hidden />{t("checkins.callRequested")}</Badge>}
            </span>
          </div>
          {checkin.client_note && <p className="whitespace-pre-wrap border-b border-line bg-surface-2 px-5 py-3 text-sm">{checkin.client_note}</p>}
          <dl className="divide-y divide-line">
            {checkin.questions.filter((q) => q.kind !== "photo" && q.kind !== "file").map((q) => (
              <div key={q.key} className="grid gap-1 px-5 py-2.5 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                <dt className="text-sm text-fg-2">{q.label}</dt>
                <dd className="flex flex-wrap items-baseline gap-x-3 text-sm">
                  <span className="whitespace-pre-wrap font-medium">{formatAnswer(q, answers[q.key], t, locale)}</span>
                  <DeltaBadge current={answers[q.key]} previous={previous?.answers[q.key]} locale={locale} />
                </dd>
              </div>
            ))}
          </dl>
          {checkin.questions.some((q) => q.kind === "photo" || q.kind === "file") && (
            <p className="border-t border-line px-5 py-3 text-xs text-fg-3">
              {t("coachExtra.quick.hasFiles")} <Link href={`/app/check-ins/${current.id}`} className="text-gold underline underline-offset-2">{t("coachExtra.quick.openFull")}</Link>
            </p>
          )}
        </Card>
      </QuickReview>
    </>
  );
}
