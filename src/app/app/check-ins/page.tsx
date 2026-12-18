import Link from "next/link";
import { ClipboardCheck, FilePlus2, Phone, Flag, Zap } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { Card } from "@/components/ui/card";
import { Button, ButtonLink } from "@/components/ui/button";
import { Alert, Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { cn } from "@/components/ui/cn";
import { CheckinStatusBadge } from "@/components/checkins/status-badge";
import { isoDateInTz } from "@/lib/training-schedule";
import { requestTime } from "@/lib/time";
import { sortByUrgency } from "@/lib/checkins/urgency";
import { archiveCheckinTemplateAction, createStandardTemplateAction } from "./actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("checkins");
const FILTERS = ["submitted", "overdue", "followup", "done", "all"] as const;
type Filter = (typeof FILTERS)[number];

export default async function CheckinsPage({ searchParams }: PageProps<"/app/check-ins">) {
  await requirePermission("checkins.manage");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const tab = sp.tab === "templates" ? "templates" : "inbox";
  const filter: Filter = FILTERS.includes(sp.f as Filter) ? (sp.f as Filter) : "submitted";
  const today = isoDateInTz(new Date(requestTime()));
  const supabase = await createClient();

  const tabs = (
    <nav aria-label={t("checkins.title")} className="mb-4 flex flex-wrap gap-x-1 border-b border-line">
      {(["inbox", "templates"] as const).map((k) => (
        <Link key={k} href={k === "inbox" ? "/app/check-ins" : "/app/check-ins?tab=templates"} aria-current={tab === k ? "page" : undefined}
          className={cn("min-h-11 whitespace-nowrap border-b-2 px-4 py-3 text-sm", tab === k ? "border-gold text-fg" : "border-transparent text-fg-3 hover:text-fg")}>
          {k === "inbox" ? t("checkins.tabInbox") : t("checkins.tabTemplates")}
        </Link>
      ))}
    </nav>
  );

  if (tab === "templates") {
    const { data: templates } = await supabase.from("checkin_templates")
      .select("id, name, description, archived_at, updated_at, checkin_questions(count)")
      .order("archived_at", { ascending: true, nullsFirst: true }).order("updated_at", { ascending: false }).limit(200);
    return (
      <>
        <PageHeader title={t("checkins.title")} description={t("checkins.subtitle")}
          actions={<ButtonLink href="/app/check-ins/vorlagen/neu"><FilePlus2 className="size-4" aria-hidden />{t("checkins.templates.new")}</ButtonLink>} />
        {tabs}
        {sp.error === "1" && <Alert tone="danger" className="mb-4">{t("errors.generic")}</Alert>}
        {!templates?.length ? (
          <EmptyState icon={<ClipboardCheck className="size-6" aria-hidden />} title={t("checkins.templates.empty")} text={t("checkins.templates.emptyText")}
            action={<form action={createStandardTemplateAction}><Button type="submit">{t("checkins.templates.standard")}</Button></form>} />
        ) : (
          <>
            <form action={createStandardTemplateAction} className="mb-4"><Button type="submit" variant="secondary" size="sm">{t("checkins.templates.standard")}</Button></form>
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {templates.map((tpl) => (
                <li key={tpl.id}>
                  <Card className={cn("flex h-full flex-col p-4", tpl.archived_at && "opacity-60")}>
                    <Link href={`/app/check-ins/vorlagen/${tpl.id}`} className="font-medium hover:text-gold">{tpl.name}</Link>
                    {tpl.description && <p className="mt-1 line-clamp-2 text-sm text-fg-2">{tpl.description}</p>}
                    <div className="mt-auto flex items-center justify-between gap-2 pt-3 text-xs text-fg-3">
                      <span>{t("checkins.templates.questions", { count: tpl.checkin_questions?.[0]?.count ?? 0 })}</span>
                      <form action={archiveCheckinTemplateAction}>
                        <input type="hidden" name="id" value={tpl.id} />
                        {tpl.archived_at && <input type="hidden" name="restore" value="1" />}
                        {tpl.archived_at && <Badge className="mr-2">{t("checkins.templates.archived")}</Badge>}
                        <button type="submit" className="min-h-9 rounded px-2 text-fg-2 hover:text-fg">
                          {tpl.archived_at ? t("checkins.templates.restore") : t("common.archive")}
                        </button>
                      </form>
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          </>
        )}
      </>
    );
  }

  let q = supabase.from("checkins")
    .select("id, title, due_date, status, submitted_at, needs_followup, call_requested, clients(id, first_name, last_name)");
  if (filter === "submitted") q = q.eq("status", "submitted").order("submitted_at", { ascending: true });
  else if (filter === "overdue") q = q.eq("status", "open").lt("due_date", today).order("due_date", { ascending: true });
  else if (filter === "followup") q = q.eq("needs_followup", true).order("due_date", { ascending: false });
  else if (filter === "done") q = q.in("status", ["reviewed", "completed"]).order("due_date", { ascending: false });
  else q = q.order("due_date", { ascending: false });
  const { data: fetched } = await q.limit(200);
  const sort = sp.sort === "faelligkeit" || filter === "done" ? "faelligkeit" : "dringlichkeit";
  const rows = sort === "dringlichkeit" ? sortByUrgency(fetched ?? [], requestTime(), today) : (fetched ?? []);
  const label: Record<Filter, string> = {
    submitted: t("checkins.filterSubmitted"), overdue: t("checkins.filterOverdue"), followup: t("checkins.filterFollowup"),
    done: t("checkins.filterDone"), all: t("checkins.filterAll"),
  };

  return (
    <>
      <PageHeader title={t("checkins.title")} description={t("checkins.subtitle")}
        actions={<ButtonLink href="/app/check-ins/schnell" variant="secondary" data-testid="quick-mode-link"><Zap className="size-4" aria-hidden />{t("coachExtra.quick.open")}</ButtonLink>} />
      {tabs}
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label={t("checkins.tabInbox")}>
        {FILTERS.map((f) => (
          <Link key={f} href={`/app/check-ins?f=${f}`} aria-current={filter === f ? "true" : undefined}
            className={cn("inline-flex min-h-9 items-center rounded-full border px-3 text-sm", filter === f ? "border-gold text-gold" : "border-line text-fg-2 hover:text-fg")}>
            {label[f]}
          </Link>
        ))}
      </div>
      {filter !== "done" && (
        <div className="mb-4 flex flex-wrap items-center gap-2 text-sm" role="group" aria-label={t("cockpit.sortLabel")}>
          <span className="text-fg-3">{t("cockpit.sortLabel")}:</span>
          {(["dringlichkeit", "faelligkeit"] as const).map((k) => (
            <Link key={k} href={`/app/check-ins?f=${filter}&sort=${k}`} aria-current={sort === k ? "true" : undefined}
              className={cn("inline-flex min-h-9 items-center rounded-full border px-3", sort === k ? "border-gold text-gold" : "border-line text-fg-2 hover:text-fg")}>
              {t(`cockpit.sort.${k}`)}
            </Link>
          ))}
        </div>
      )}
      {!rows?.length ? (
        <EmptyState icon={<ClipboardCheck className="size-6" aria-hidden />} title={t("checkins.emptyInbox")} text={t("checkins.emptyInboxText")} />
      ) : (
        <Card>
          <ul className="divide-y divide-line" data-testid="checkin-inbox">
            {rows.map((c) => {
              const client = c.clients as { id: string; first_name: string; last_name: string } | null;
              return (
                <li key={c.id}>
                  <Link href={`/app/check-ins/${c.id}?f=${filter}&sort=${sort}`} className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 hover:bg-surface-2">
                    <span className="min-w-40 flex-1 truncate font-medium">{client ? `${client.first_name} ${client.last_name}`.trim() : "–"}</span>
                    <span className="text-sm text-fg-2">{c.title}</span>
                    <span className="text-sm tabular-nums text-fg-3">{t("checkins.due", { date: formatDate(c.due_date, locale) })}</span>
                    {c.call_requested && <span title={t("checkins.callRequested")}><Phone className="size-4 text-gold" aria-label={t("checkins.callRequested")} /></span>}
                    {c.needs_followup && <span title={t("checkins.followup")}><Flag className="size-4 text-warning" aria-label={t("checkins.followup")} /></span>}
                    <CheckinStatusBadge status={c.status} dueDate={c.due_date} today={today} t={t} />
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </>
  );
}
