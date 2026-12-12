import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { loadOrgTz } from "@/server/calendar";
import { loadAssessments, toSessions } from "@/server/assessments";
import { isoDateInTz } from "@/lib/training-schedule";
import { requestTime } from "@/lib/time";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge, PageHeader } from "@/components/ui/feedback";
import { ButtonLink } from "@/components/ui/button";
import { PrintButton } from "@/components/ui/print-button";
import { cn } from "@/components/ui/cn";
import { AssessmentComparison } from "@/components/assessments/comparison";
import { AssessmentMetaForm, CreateAssessmentForm, ResultsForm } from "./forms";
import { PrintLogo } from "@/components/brand/logo";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("assessments");

export default async function ClientAssessmentsPage({ params, searchParams }: PageProps<"/app/kunden/[id]/assessments">) {
  const { membership, permissions } = await requireStaff();
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data: client } = await supabase.from("clients").select("id, first_name, last_name").eq("id", id).maybeSingle();
  if (!client) notFound();
  const canEdit = permissions.has("training.manage");
  const [list, { data: templates }, tz] = await Promise.all([
    loadAssessments(id),
    supabase.from("assessment_templates").select("id, name").is("archived_at", null).order("name"),
    loadOrgTz(membership.organizationId),
  ]);
  const today = isoDateInTz(new Date(requestTime()), tz);
  const selected = list.find((a) => a.id === sp.a);
  const name = `${client.first_name} ${client.last_name ?? ""}`.trim();

  return (
    <>
      <Link href={`/app/kunden/${id}`} className="mb-2 inline-block text-sm text-fg-2 hover:text-fg print:hidden">← {name}</Link>
      <PrintLogo className="mb-4 hidden print:inline-flex" />
      <PageHeader title={t("assessments.clientPageTitle", { name })} description={t("assessments.clientPageSubtitle")} actions={<PrintButton label={t("assessments.print")} />} />
      <Alert className="mb-6">{t("assessments.disclaimer")}</Alert>
      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-6">
          <Card><CardHeader title={t("assessments.comparison")} /><AssessmentComparison sessions={toSessions(list)} selected={selected?.id} /></Card>
          {selected && (
            <Card data-testid="assessment-detail">
              <CardHeader title={selected.title} description={formatDate(selected.performed_on, locale)} />
              <CardBody>
                {canEdit ? <ResultsForm id={selected.id} clientId={id} tests={selected.tests} results={selected.results} /> : (
                  <dl className="space-y-2 text-sm">{selected.tests.map((x) => <div key={x.key} className="flex justify-between"><dt>{x.label}</dt><dd className="tabular-nums">{selected.results[x.key]?.value ?? "–"}</dd></div>)}</dl>
                )}
              </CardBody>
            </Card>
          )}
          {list.some((a) => a.coach_comment) && (
            <Card className="hidden print:block"><CardHeader title={t("assessments.comment")} /><CardBody className="space-y-3 text-sm">
              {list.filter((a) => a.coach_comment).map((a) => <p key={a.id}><strong>{formatDate(a.performed_on, locale)}:</strong> {a.coach_comment}</p>)}
            </CardBody></Card>
          )}
        </div>
        <div className="space-y-6 print:hidden">
          {canEdit && (
            <Card><CardHeader title={t("assessments.newAssessment")} /><CardBody>
              {templates?.length ? <CreateAssessmentForm clientId={id} templates={templates} today={today} /> : (
                <div className="space-y-3"><p className="text-sm text-fg-3">{t("assessments.noTemplates")}</p><ButtonLink href="/app/assessments" size="sm" variant="secondary">{t("assessments.manageTemplates")}</ButtonLink></div>
              )}
            </CardBody></Card>
          )}
          {selected && canEdit && (
            <Card><CardHeader title={t("assessments.details")} /><CardBody><AssessmentMetaForm a={selected} clientId={id} /></CardBody></Card>
          )}
          <Card><CardHeader title={t("assessments.history")} />
            <ul className="divide-y divide-line" data-testid="assessment-list">
              {!list.length && <li className="px-5 py-3 text-sm text-fg-3">{t("assessments.noAssessments")}</li>}
              {list.map((a) => (
                <li key={a.id}>
                  <Link href={`/app/kunden/${id}/assessments?a=${a.id}`} className={cn("flex min-h-12 items-center gap-2 px-5 py-2 hover:bg-surface-2", a.id === selected?.id && "bg-surface-2")}>
                    <span className="flex-1"><span className="block text-sm font-medium">{a.title}</span><span className="text-xs text-fg-3">{formatDate(a.performed_on, locale)}</span></span>
                    {a.visible_to_client && <Badge tone="gold">{t("assessments.shared")}</Badge>}
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
