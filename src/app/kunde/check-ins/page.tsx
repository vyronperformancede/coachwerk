import Link from "next/link";
import { ClipboardCheck, MessageSquareText } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { Card } from "@/components/ui/card";
import { Alert, Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { ButtonLink } from "@/components/ui/button";
import { CheckinStatusBadge } from "@/components/checkins/status-badge";
import { nextDueDate } from "@/lib/checkins/questions";
import { isoDateInTz } from "@/lib/training-schedule";
import { requestTime } from "@/lib/time";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("checkins");

export default async function ClientCheckinsPage({ searchParams }: PageProps<"/kunde/check-ins">) {
  const { clientId } = await requireClient();
  const { t, locale } = await getT();
  const sp = await searchParams;
  const supabase = await createClient();
  await supabase.rpc("sync_due_checkins", { p_client: clientId });
  const today = isoDateInTz(new Date(requestTime()));
  const [{ data: open }, { data: history }, { data: schedules }] = await Promise.all([
    supabase.from("checkins").select("id, title, due_date, status").eq("client_id", clientId).eq("status", "open").order("due_date", { ascending: false }),
    supabase.from("checkins").select("id, title, due_date, status, checkin_feedback(count)").eq("client_id", clientId).neq("status", "open")
      .order("due_date", { ascending: false }).limit(30),
    supabase.from("checkin_schedules").select("start_date, interval_days").eq("client_id", clientId).eq("active", true),
  ]);
  const nextDates = (schedules ?? []).map((s) => nextDueDate(s.start_date, s.interval_days, today)).filter((d) => !(open ?? []).some((c) => c.due_date === d)).sort();
  const next = nextDates[0];

  return (
    <>
      <PageHeader title={t("checkinClient.title")} description={t("checkinClient.subtitle")} />
      {sp.sent === "1" && <Alert tone="success" className="mb-4">{t("checkinClient.submitted")}</Alert>}
      <section aria-labelledby="ci-open" className="mb-6 space-y-3">
        <h2 id="ci-open" className="text-lg font-semibold">{t("checkinClient.open")}</h2>
        {!open?.length ? (
          <EmptyState icon={<ClipboardCheck className="size-6" aria-hidden />} title={t("checkinClient.none")}
            text={next ? t("checkinClient.next", { date: formatDate(next, locale) }) : !schedules?.length ? t("checkinClient.noSchedule") : undefined} />
        ) : (
          <ul className="space-y-3" data-testid="open-checkins">
            {open.map((c) => (
              <li key={c.id}>
                <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <p className="font-medium">{c.title}</p>
                    <p className="mt-0.5 flex items-center gap-2 text-sm text-fg-2">{t("checkins.due", { date: formatDate(c.due_date, locale) })}
                      <CheckinStatusBadge status={c.status} dueDate={c.due_date} today={today} t={t} /></p>
                  </div>
                  <ButtonLink href={`/kunde/check-ins/${c.id}`}>{t("checkinClient.start")}</ButtonLink>
                </Card>
              </li>
            ))}
            {next && <li className="text-sm text-fg-3">{t("checkinClient.next", { date: formatDate(next, locale) })}</li>}
          </ul>
        )}
      </section>
      {!!history?.length && (
        <section aria-labelledby="ci-history">
          <h2 id="ci-history" className="mb-3 text-lg font-semibold">{t("checkinClient.history")}</h2>
          <Card>
            <ul className="divide-y divide-line">
              {history.map((c) => {
                const fb = (c.checkin_feedback as { count: number }[] | null)?.[0]?.count ?? 0;
                return (
                  <li key={c.id}>
                    <Link href={`/kunde/check-ins/${c.id}`} className="flex min-h-14 items-center justify-between gap-3 px-4 py-3 hover:bg-surface-2">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{c.title}</span>
                        <span className="text-xs text-fg-3">{formatDate(c.due_date, locale)}</span>
                      </span>
                      <span className="flex items-center gap-2">
                        {fb > 0 && <Badge tone="gold"><MessageSquareText className="mr-1 size-3" aria-hidden />{t("checkinClient.feedbackNew")}</Badge>}
                        <CheckinStatusBadge status={c.status} dueDate={c.due_date} today={today} t={t} />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>
        </section>
      )}
    </>
  );
}
