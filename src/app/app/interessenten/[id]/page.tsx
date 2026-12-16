import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarPlus } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate, formatDateTime } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { getProfile, requirePermission } from "@/server/auth";
import { loadHosts, loadOrgTz } from "@/server/calendar";
import { fillTemplate, loadEmailTemplates, loadLead, type LeadQuestion } from "@/server/leads";
import { loadPackages } from "@/server/contracts";
import { LeadOfferForm } from "@/components/contracts/contract-forms";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge, PageHeader } from "@/components/ui/feedback";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import {
  ConvertLeadButton, DeleteActivityButton, DeleteLeadButton, LeadActivityForm, LeadEmailComposer, LeadForm, LeadStatusSelect,
} from "@/components/leads/lead-forms";
import { pageMetadata } from "@/lib/page-meta";
import { buildQuizPreview, QUIZ_KEYS, quizAnswersFromLead, scoreQuizLead } from "@/lib/lead-quiz";
import { QuizPreviewView } from "@/components/lead-quiz/quiz-preview";

export const generateMetadata = () => pageMetadata("lead");

function answerText(v: unknown, t: (k: MessageKey) => string): string {
  if (Array.isArray(v)) return v.join(", ");
  if (typeof v === "boolean") return v ? t("leads.detail.yes") : t("leads.detail.no");
  return String(v);
}

export default async function LeadPage({ params }: PageProps<"/app/interessenten/[id]">) {
  const { id } = await params;
  const { user, membership, permissions } = await requirePermission("leads.manage");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { t, locale } = await getT();
  const [lead, team, templates, tz, profile, packages] = await Promise.all([
    loadLead(id), loadHosts(membership.organizationId), loadEmailTemplates(), loadOrgTz(membership.organizationId), getProfile(), loadPackages(),
  ]);
  if (!lead) notFound();
  const coach = profile?.display_name || profile?.full_name || "";
  const offered = packages.find((p) => p.id === lead.package_id);
  const vars = { firstName: lead.first_name, lastName: lead.last_name, coach, packageName: offered?.name ?? "" };
  const filled = templates.filter((x) => x.purpose !== "client").map((x) => ({ id: x.id, name: x.name, subject: fillTemplate(x.subject, vars), body: fillTemplate(x.body, vars) }));
  const questions = ((lead.lead_forms?.questions ?? []) as unknown as LeadQuestion[]);
  const answers = (lead.answers ?? {}) as Record<string, unknown>;
  const answerKeys = Object.keys(answers);
  const quiz = lead.source === "quiz" ? quizAnswersFromLead(answers) : null;
  const quizMessage = typeof answers.message === "string" ? answers.message : "";
  const quizScore = quiz ? scoreQuizLead(quiz, { phone: !!lead.phone, message: !!quizMessage }) : null;
  const labelOf = (k: string) => questions.find((q) => q.key === k)?.label ?? k;
  const teamName = (uid: string | null) => team.find((m) => m.id === uid)?.name;

  return (
    <>
      <Link href="/app/interessenten" className="mb-3 inline-flex items-center gap-1 text-sm text-fg-2 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("leads.title")}</Link>
      <PageHeader title={`${lead.first_name} ${lead.last_name}`.trim()} description={t("leads.createdOn", { date: formatDate(lead.created_at, locale) })}
        actions={<div className="w-56"><LeadStatusSelect id={lead.id} status={lead.status} /></div>} />
      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          {quiz && quizScore && (
            <Card data-testid="lead-quiz-card">
              <CardHeader title={t("leadQuiz.lead.title")} description={lead.privacy_consent_at ? t("leads.detail.consent", { date: formatDateTime(lead.privacy_consent_at, locale, tz) }) : undefined}
                action={<Badge tone={quizScore.tier === "hot" ? "danger" : quizScore.tier === "warm" ? "warning" : "neutral"}>{t(`leadQuiz.lead.tiers.${quizScore.tier}`)}</Badge>} />
              <CardBody className="space-y-5">
                <div className="space-y-1">
                  <p className="text-sm font-medium">{t("leadQuiz.lead.score", { score: quizScore.score })}</p>
                  <ul className="flex flex-wrap gap-2">
                    {quizScore.reasons.map((r) => <li key={r.key} className="rounded-full border border-line px-2.5 py-0.5 text-xs text-fg-2">{t(`leadQuiz.lead.reasons.${r.key}`)} (+{r.points})</li>)}
                  </ul>
                  <p className="text-xs text-fg-3">{t("leadQuiz.lead.scoreHint")}</p>
                </div>
                <dl className="grid gap-3 sm:grid-cols-2">
                  {QUIZ_KEYS.map((k) => (
                    <div key={k}>
                      <dt className="text-xs text-fg-3">{t(`leadQuiz.questions.${k}`)}</dt>
                      <dd className="text-sm">{t(`leadQuiz.options.${k}.${quiz[k]}` as MessageKey)}</dd>
                    </div>
                  ))}
                  {quizMessage && <div className="sm:col-span-2"><dt className="text-xs text-fg-3">{t("leadQuiz.lead.message")}</dt><dd className="whitespace-pre-line text-sm">{quizMessage}</dd></div>}
                </dl>
                <details className="rounded-lg border border-line p-3">
                  <summary className="cursor-pointer text-sm font-medium">{t("leadQuiz.lead.preview")}</summary>
                  <div className="mt-4"><QuizPreviewView preview={buildQuizPreview(quiz)} t={t} locale={locale} compact /></div>
                </details>
              </CardBody>
            </Card>
          )}

          {!quiz && <Card>
            <CardHeader title={t("leads.detail.answers")} description={[
              lead.lead_forms?.title ? t("leads.detail.form", { title: lead.lead_forms.title }) : null,
              lead.referral_codes?.code ? t("leads.detail.referral", { code: lead.referral_codes.code }) : null,
              lead.privacy_consent_at ? t("leads.detail.consent", { date: formatDateTime(lead.privacy_consent_at, locale, tz) }) : null,
            ].filter(Boolean).join(" · ")} />
            <CardBody>
              {answerKeys.length === 0 ? <p className="text-sm text-fg-2">{t("leads.detail.noAnswers")}</p> : (
                <dl className="space-y-3">
                  {answerKeys.map((k) => (
                    <div key={k}>
                      <dt className="text-xs text-fg-3">{labelOf(k)}</dt>
                      <dd className="whitespace-pre-line text-sm">{answerText(answers[k], t)}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </CardBody>
          </Card>}

          <Card>
            <CardHeader title={t("leads.detail.activities")} />
            <CardBody className="space-y-4">
              <LeadActivityForm leadId={lead.id} />
              {lead.activities.length === 0 ? <p className="text-sm text-fg-2">{t("leads.detail.noActivities")}</p> : (
                <ol className="space-y-3 border-l border-line pl-4">
                  {lead.activities.map((a) => (
                    <li key={a.id} className="relative">
                      <span className="absolute -left-[21px] top-1.5 size-2 rounded-full bg-gold" aria-hidden />
                      <div className="flex items-start gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs text-fg-3">
                            <Badge className="mr-2">{t(`leads.detail.kinds.${a.kind}` as MessageKey)}</Badge>
                            {formatDateTime(a.created_at, locale, tz)}{a.created_by && teamName(a.created_by) ? ` · ${teamName(a.created_by)}` : ""}
                          </p>
                          <p className="mt-1 whitespace-pre-line text-sm">
                            {a.kind === "system" && (a.body === "form_submitted" || a.body === "converted") ? t(`leads.detail.system.${a.body}`)
                              : a.kind === "system" && a.body === "quiz_submitted" ? t("leadQuiz.lead.submitted")
                              : a.kind === "status" ? (a.body ?? "").split(" → ").map((s) => t(`leads.statuses.${s}` as MessageKey)).join(" → ")
                              : a.body}
                          </p>
                        </div>
                        {a.kind === "note" && a.created_by === user.id && <DeleteActivityButton id={a.id} leadId={lead.id} />}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t("leads.detail.email")} />
            <CardBody><LeadEmailComposer leadId={lead.id} email={lead.email} templates={filled} /></CardBody>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title={t("leads.detail.contact")} />
            <CardBody><LeadForm lead={lead} team={team} me={user.id} /></CardBody>
          </Card>
          {packages.length > 0 && !lead.converted_client_id && (
            <Card>
              <CardHeader title={t("contracts.offer.title")} />
              <CardBody><LeadOfferForm leadId={lead.id} packages={packages.filter((p) => p.is_active)} current={lead.package_id ?? null} /></CardBody>
            </Card>
          )}
          <Card>
            <CardHeader title={t("leads.detail.appointments")} action={permissions.has("calendar.manage") ? (
              <Link href={`/app/kalender/neu?interessent=${lead.id}`} className={buttonClasses("ghost", "sm")}><CalendarPlus className="size-4" aria-hidden />{t("leads.detail.planCall")}</Link>
            ) : undefined} />
            <CardBody>
              {lead.appointments.length === 0 ? <p className="text-sm text-fg-2">{t("leads.detail.noAppointments")}</p> : (
                <ul className="space-y-2 text-sm">
                  {lead.appointments.map((a) => (
                    <li key={a.id}><Link href={`/app/kalender/${a.id}`} className="hover:text-gold">{formatDateTime(a.starts_at, locale, tz)} · {a.title}</Link>
                      {a.status !== "scheduled" && <Badge className="ml-2">{t(`calendar.statuses.${a.status}`)}</Badge>}</li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardBody className="space-y-3">
              {lead.converted_client_id ? (
                <div className="flex flex-wrap gap-2">
                  <ButtonLink href={`/app/kunden/${lead.converted_client_id}`} variant="secondary">{t("leads.detail.openClient")}</ButtonLink>
                  {permissions.has("contracts.manage") && <ButtonLink href={`/app/vertraege/neu?kunde=${lead.converted_client_id}`}>{t("contracts.newContract")}</ButtonLink>}
                </div>
              ) : permissions.has("clients.manage") ? <ConvertLeadButton id={lead.id} /> : null}
              <DeleteLeadButton id={lead.id} />
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
