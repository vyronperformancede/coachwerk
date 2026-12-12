import { notFound } from "next/navigation";
import Link from "next/link";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { formatDate, formatNumber } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { surveyStats, type SurveyAnswers, type SurveyQuestion } from "@/lib/surveys";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge, PageHeader, StatCard } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { SendSurveyForm } from "../forms";
import { setSurveyStatusAction } from "../actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("survey");

export default async function SurveyPage({ params }: PageProps<"/app/kundenbindung/[surveyId]">) {
  await requirePermission("clients.manage");
  const { surveyId } = await params;
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data: survey } = await supabase.from("surveys").select("id, title, kind, intro, status, questions").eq("id", surveyId).maybeSingle();
  if (!survey) notFound();
  const [{ data: requests }, { data: clients }] = await Promise.all([
    supabase.from("survey_requests").select("id, client_id, sent_at, responded_at, declined_at, answers, questions, clients(first_name, last_name)").eq("survey_id", surveyId).order("sent_at", { ascending: false }),
    supabase.from("clients").select("id, first_name, last_name, user_id").in("status", ["active", "paused", "onboarding"]).is("archived_at", null).not("user_id", "is", null).order("first_name"),
  ]);
  const reqs = (requests ?? []).map((r) => ({ ...r, answers: r.answers as SurveyAnswers | null }));
  const st = surveyStats(reqs);
  const openIds = new Set(reqs.filter((r) => !r.responded_at && !r.declined_at).map((r) => r.client_id));
  const questions = survey.questions as unknown as SurveyQuestion[];

  return (
    <>
      <PageHeader title={survey.title} description={t(`retention.kinds.${survey.kind}` as MessageKey)}
        actions={<>
          <Link href="/app/kundenbindung?tab=surveys" className="text-sm text-fg-2 hover:text-fg">{t("common.back")}</Link>
          <form action={setSurveyStatusAction}>
            <input type="hidden" name="id" value={survey.id} />
            <input type="hidden" name="status" value={survey.status === "active" ? "closed" : "active"} />
            <Button type="submit" size="sm" variant="secondary">{survey.status === "active" ? t("retention.close") : t("retention.reopen")}</Button>
          </form>
        </>} />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label={t("retention.stats.sent")} value={st.sent} />
        <StatCard label={t("retention.stats.answered")} value={st.answered} hint={st.responseRate != null ? `${formatNumber(st.responseRate * 100, locale, 0)} %` : undefined} />
        <StatCard label={t("retention.stats.avgRating")} value={st.avgRating != null ? `${formatNumber(st.avgRating, locale, 1)}/5` : "–"} />
        <StatCard label={t("retention.stats.nps")} value={st.nps ?? "–"} hint={t("retention.stats.npsHint")} />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
        <div className="space-y-6">
          {survey.status === "active" && (
            <Card><CardHeader title={t("retention.sendTitle")} /><CardBody>
              <SendSurveyForm surveyId={survey.id} clients={(clients ?? []).map((c) => ({ id: c.id, name: `${c.first_name} ${c.last_name ?? ""}`.trim(), open: openIds.has(c.id) }))} />
            </CardBody></Card>
          )}
          <Card><CardHeader title={t("retention.questionsTitle")} /><CardBody>
            <ol className="list-decimal space-y-1 pl-5 text-sm text-fg-2">{questions.map((q) => <li key={q.key}>{q.label}</li>)}</ol>
          </CardBody></Card>
        </div>
        <Card><CardHeader title={t("retention.responses")} />
          {!reqs.length ? <CardBody><p className="text-sm text-fg-3">{t("retention.noResponses")}</p></CardBody> : (
            <ul className="divide-y divide-line" data-testid="survey-responses">
              {reqs.map((r) => {
                const c = r.clients as { first_name: string; last_name: string | null } | null;
                const qs = r.questions as unknown as SurveyQuestion[];
                return (
                  <li key={r.id} className="px-5 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="flex-1 font-medium">{c ? `${c.first_name} ${c.last_name ?? ""}`.trim() : "–"}</span>
                      <span className="text-xs text-fg-3">{formatDate(r.sent_at, locale)}</span>
                      {r.responded_at ? <Badge tone="success">{t("retention.answered")}</Badge> : r.declined_at ? <Badge>{t("retention.declined")}</Badge> : <Badge tone="warning">{t("retention.pending")}</Badge>}
                    </div>
                    {r.answers && (
                      <dl className="mt-2 space-y-1 text-sm">
                        {qs.filter((q) => r.answers![q.key] != null).map((q) => (
                          <div key={q.key}><dt className="text-fg-3">{q.label}</dt><dd className="whitespace-pre-line text-fg">{String(r.answers![q.key])}{q.kind === "rating" ? " / 5" : q.kind === "nps" ? " / 10" : ""}</dd></div>
                        ))}
                      </dl>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
