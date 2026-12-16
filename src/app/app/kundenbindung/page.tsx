import Link from "next/link";
import { HeartHandshake, MessageSquareHeart, Radar } from "lucide-react";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { formatDate, formatNumber } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { loadOrgTz } from "@/server/calendar";
import { addDaysIso, dayInTz } from "@/lib/calendar";
import { requestTime } from "@/lib/time";
import { surveyStats, type SurveyAnswers } from "@/lib/surveys";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { cn } from "@/components/ui/cn";
import { CreateSurveyForm, RadarMessage } from "./forms";
import { loadChurnRadar } from "@/server/churn-radar";
import { messageReason, reasonParams, CHURN_THRESHOLDS } from "@/lib/churn-radar";
import { messagesFor } from "@/i18n/dictionaries";
import { createTranslator } from "@/i18n/translate";
import { createRetentionTaskAction } from "./actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("retention");
const TABS = ["radar", "overview", "surveys"] as const;
type Tab = (typeof TABS)[number];
const INACTIVE_DAYS = [7, 14, 30] as const;

export default async function RetentionPage({ searchParams }: PageProps<"/app/kundenbindung">) {
  const { membership } = await requirePermission("clients.manage");
  const sp = await searchParams;
  const tab: Tab = TABS.includes(sp.tab as Tab) ? (sp.tab as Tab) : "radar";
  const { t, locale } = await getT();
  const supabase = await createClient();

  const nav = (
    <nav aria-label={t("retention.title")} className="mb-4 flex gap-1 overflow-x-auto border-b border-line">
      {TABS.map((k) => (
        <Link key={k} href={`/app/kundenbindung?tab=${k}`} aria-current={tab === k ? "page" : undefined}
          className={cn("min-h-11 whitespace-nowrap border-b-2 px-4 py-3 text-sm", tab === k ? "border-gold text-fg" : "border-transparent text-fg-3 hover:text-fg")}>
          {t(`retention.tabs.${k}` as MessageKey)}
        </Link>
      ))}
    </nav>
  );
  const header = <PageHeader title={t("retention.title")} description={t("retention.subtitle")} />;

  if (tab === "radar") {
    const all = sp.alle === "1";
    const entries = await loadChurnRadar(membership.organizationId);
    const atRisk = entries.filter((e) => e.level !== "low");
    const list = all ? entries : atRisk;
    const count = (level: "high" | "medium") => atRisk.filter((e) => e.level === level).length;
    return (
      <>
        {header}{nav}
        <p className="mb-3 max-w-3xl text-sm text-fg-2">{t("churnRadar.intro")}</p>
        <div className="mb-4 flex flex-wrap items-center gap-2 text-sm" data-testid="radar-summary">
          <Badge tone="danger">{t("churnRadar.summary.high")}: {count("high")}</Badge>
          <Badge tone="warning">{t("churnRadar.summary.medium")}: {count("medium")}</Badge>
          <Badge tone="gold">{t("churnRadar.summary.contacted")}: {atRisk.filter((e) => e.contactedRecently).length}</Badge>
          <Link href={`/app/kundenbindung?tab=radar${all ? "" : "&alle=1"}`} className="min-h-9 rounded-full border border-line px-3 py-1.5 text-fg-3 hover:text-fg">
            {all ? t("churnRadar.filter.risk") : t("churnRadar.filter.all")}
          </Link>
        </div>
        {!list.length ? <EmptyState icon={<Radar className="size-6" aria-hidden />} title={t("churnRadar.empty")} text={t("churnRadar.emptyText")} /> : (
          <Card><ul className="divide-y divide-line" data-testid="radar-list">
            {list.map((e) => {
              // Vorschlag in der Sprache des Kunden (falls bekannt), sonst in der des Coaches
              const tc = e.locale && e.locale !== locale ? createTranslator(messagesFor(e.locale)) : t;
              const suggestion = tc(`churnRadar.messages.${messageReason(e.reasons)}` as MessageKey, { name: e.firstName });
              return (
                <li key={e.clientId} className="flex flex-wrap items-start gap-x-4 gap-y-2 px-5 py-4" data-level={e.level}>
                  <div className="min-w-48 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/app/kunden/${e.clientId}`} className="font-medium hover:text-gold">{e.name}</Link>
                      <Badge tone={e.level === "high" ? "danger" : e.level === "medium" ? "warning" : "success"}>{t(`churnRadar.levels.${e.level}` as MessageKey)}</Badge>
                      <span className="text-xs tabular-nums text-fg-3" title={t("churnRadar.scoreHint", { medium: CHURN_THRESHOLDS.medium, high: CHURN_THRESHOLDS.high })}>{t("churnRadar.score", { score: e.score })}</span>
                      {e.contactedRecently && e.lastStaffMessageAt && <Badge tone="gold">{t("churnRadar.contacted", { date: formatDate(e.lastStaffMessageAt, locale) })}</Badge>}
                    </div>
                    {e.reasons.length > 0 && (
                      <ul className="space-y-0.5 text-sm text-fg-2">
                        {e.reasons.map((r) => <li key={r.key} className="flex gap-2"><span aria-hidden className="text-fg-3">•</span>{t(`churnRadar.reasons.${r.key}` as MessageKey, reasonParams(r.params, (n) => formatNumber(n, locale, 1)))}</li>)}
                      </ul>
                    )}
                  </div>
                  {e.level !== "low" && <div className="w-full sm:w-auto sm:max-w-md sm:flex-1"><RadarMessage clientId={e.clientId} name={e.firstName} suggestion={suggestion} hasAccount={e.hasAccount} /></div>}
                </li>
              );
            })}
          </ul></Card>
        )}
        <details className="mt-4 max-w-3xl text-sm text-fg-3">
          <summary className="cursor-pointer text-fg-2">{t("churnRadar.howTitle")}</summary>
          <p className="mt-2">{t("churnRadar.how")} {t("churnRadar.scoreHint", { medium: CHURN_THRESHOLDS.medium, high: CHURN_THRESHOLDS.high })}</p>
        </details>
      </>
    );
  }

  if (tab === "surveys") {
    const [{ data: surveys }, { data: requests }] = await Promise.all([
      supabase.from("surveys").select("id, title, kind, status, created_at").order("created_at", { ascending: false }),
      supabase.from("survey_requests").select("survey_id, answers, responded_at, declined_at"),
    ]);
    return (
      <>
        {header}{nav}
        <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
          <Card><CardHeader title={t("retention.newSurvey")} description={t("retention.voluntary")} /><CardBody><CreateSurveyForm /></CardBody></Card>
          {!surveys?.length ? <EmptyState icon={<MessageSquareHeart className="size-6" aria-hidden />} title={t("retention.noSurveys")} /> : (
            <Card><ul className="divide-y divide-line" data-testid="survey-list">
              {surveys.map((s) => {
                const st = surveyStats((requests ?? []).filter((r) => r.survey_id === s.id).map((r) => ({ ...r, answers: r.answers as SurveyAnswers | null })));
                return (
                  <li key={s.id}>
                    <Link href={`/app/kundenbindung/${s.id}`} className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 hover:bg-surface-2">
                      <span className="min-w-40 flex-1 font-medium">{s.title}</span>
                      <Badge>{t(`retention.kinds.${s.kind}` as MessageKey)}</Badge>
                      {s.status === "closed" && <Badge tone="warning">{t("retention.closed")}</Badge>}
                      <span className="text-sm tabular-nums text-fg-3">{t("retention.answeredOf", { answered: st.answered, sent: st.sent })}</span>
                      {st.avgRating != null && <span className="text-sm tabular-nums text-fg-2">Ø {st.avgRating}/5</span>}
                    </Link>
                  </li>
                );
              })}
            </ul></Card>
          )}
        </div>
      </>
    );
  }

  const days = INACTIVE_DAYS.includes(Number(sp.tage) as 7) ? Number(sp.tage) : 14;
  const all = sp.alle === "1";
  const tz = await loadOrgTz(membership.organizationId);
  const today = dayInTz(new Date(requestTime()), tz);
  const soon = addDaysIso(today, 30);
  const inactiveBefore = new Date(requestTime() - days * 86_400_000).toISOString();
  const { data: rows } = await supabase.rpc("client_engagement", { p_org: membership.organizationId });

  const list = (rows ?? []).map((r) => {
    const signals: { key: string; tone: "warning" | "danger" | "info" | "neutral"; text: string }[] = [];
    if (!r.last_activity_at || r.last_activity_at < inactiveBefore)
      signals.push({ key: "inactive", tone: "warning", text: r.last_activity_at ? t("retention.signals.inactiveSince", { date: formatDate(r.last_activity_at, locale) }) : t("retention.signals.noActivity") });
    if (r.overdue_checkins > 0) signals.push({ key: "overdue", tone: "danger", text: t("retention.signals.overdue", { count: r.overdue_checkins }) });
    if (r.contract_end && r.contract_end >= today && r.contract_end <= soon) signals.push({ key: "contract", tone: "info", text: t("retention.signals.contractEnds", { date: formatDate(r.contract_end, locale) }) });
    if (r.coaching_end && r.coaching_end >= today && r.coaching_end <= soon) signals.push({ key: "coaching", tone: "info", text: t("retention.signals.coachingEnds", { date: formatDate(r.coaching_end, locale) }) });
    if (r.last_rating != null && Number(r.last_rating) <= 2) signals.push({ key: "rating", tone: "warning", text: t("retention.signals.lowRating", { rating: Number(r.last_rating) }) });
    if (r.follow_up_at && r.follow_up_at < today) signals.push({ key: "followup", tone: "neutral", text: t("retention.signals.followUpDue", { date: formatDate(r.follow_up_at, locale) }) });
    return { ...r, signals };
  }).filter((r) => all || r.signals.length > 0)
    .sort((a, b) => b.signals.length - a.signals.length || `${a.last_name}`.localeCompare(`${b.last_name}`));

  return (
    <>
      {header}{nav}
      <p className="mb-3 text-sm text-fg-3">{t("retention.signalsHint")}</p>
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-fg-3">{t("retention.inactiveFor")}</span>
        {INACTIVE_DAYS.map((d) => (
          <Link key={d} href={`/app/kundenbindung?tab=overview&tage=${d}${all ? "&alle=1" : ""}`} aria-current={d === days ? "true" : undefined}
            className={cn("min-h-9 rounded-full border px-3 py-1.5", d === days ? "border-gold text-fg" : "border-line text-fg-3 hover:text-fg")}>
            {t("retention.days", { count: d })}
          </Link>
        ))}
        <Link href={`/app/kundenbindung?tab=overview&tage=${days}${all ? "" : "&alle=1"}`} className="min-h-9 rounded-full border border-line px-3 py-1.5 text-fg-3 hover:text-fg">
          {all ? t("retention.onlySignals") : t("retention.showAll")}
        </Link>
      </div>
      {!list.length ? <EmptyState icon={<HeartHandshake className="size-6" aria-hidden />} title={t("retention.noSignals")} text={t("retention.noSignalsText")} /> : (
        <Card><ul className="divide-y divide-line" data-testid="engagement-list">
          {list.map((r) => (
            <li key={r.client_id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
              <Link href={`/app/kunden/${r.client_id}`} className="min-w-40 flex-1 font-medium hover:text-gold">{`${r.first_name} ${r.last_name ?? ""}`.trim()}</Link>
              <div className="flex flex-wrap gap-1.5">
                {r.signals.map((s) => <Badge key={s.key} tone={s.tone}>{s.text}</Badge>)}
                {r.follow_up_at && r.follow_up_at >= today && <Badge tone="gold">{t("retention.followUpOn", { date: formatDate(r.follow_up_at, locale) })}</Badge>}
                {r.surveys_open > 0 && <Badge>{t("retention.surveyOpen")}</Badge>}
              </div>
              <form action={createRetentionTaskAction} className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                <input type="hidden" name="clientId" value={r.client_id} />
                <input type="hidden" name="title" value={t("retention.taskTitle", { name: `${r.first_name} ${r.last_name ?? ""}`.trim() })} />
                <label className="sr-only" htmlFor={`due-${r.client_id}`}>{t("retention.followUpDate")}</label>
                <Input id={`due-${r.client_id}`} type="date" name="due" required defaultValue={addDaysIso(today, 2)} min={today} className="h-9 w-40" />
                <Button type="submit" size="sm" variant="secondary">{t("retention.planFollowUp")}</Button>
              </form>
            </li>
          ))}
        </ul></Card>
      )}
    </>
  );
}
