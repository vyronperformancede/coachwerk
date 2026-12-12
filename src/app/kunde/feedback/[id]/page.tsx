import { notFound } from "next/navigation";
import Link from "next/link";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import type { SurveyAnswers, SurveyQuestion } from "@/lib/surveys";
import { Card, CardBody } from "@/components/ui/card";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { AnswerSurveyForm } from "../forms";
import { declineSurveyAction } from "../actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("feedback");

export default async function ClientSurveyPage({ params }: PageProps<"/kunde/feedback/[id]">) {
  const { clientId } = await requireClient();
  const { id } = await params;
  const { t } = await getT();
  const supabase = await createClient();
  const { data: r } = await supabase.from("survey_requests").select("id, title, intro, questions, responded_at, declined_at, answers")
    .eq("id", id).eq("client_id", clientId).maybeSingle();
  if (!r) notFound();
  const questions = r.questions as unknown as SurveyQuestion[];
  const answers = r.answers as SurveyAnswers | null;
  return (
    <>
      <PageHeader title={r.title} actions={<Link href="/kunde/feedback" className="text-sm text-fg-2 hover:text-fg">{t("common.back")}</Link>} />
      <Card><CardBody className="space-y-4">
        {r.intro && <p className="whitespace-pre-line text-sm text-fg-2">{r.intro}</p>}
        {r.responded_at ? (
          <>
            <Alert tone="success">{t("feedback.thanksText")}</Alert>
            <dl className="space-y-2 text-sm">
              {questions.filter((q) => answers?.[q.key] != null).map((q) => (
                <div key={q.key}><dt className="text-fg-3">{q.label}</dt><dd className="whitespace-pre-line">{String(answers![q.key])}</dd></div>
              ))}
            </dl>
          </>
        ) : r.declined_at ? <Alert>{t("feedback.declinedText")}</Alert> : (
          <>
            <p className="text-xs text-fg-3">{t("feedback.voluntary")}</p>
            <AnswerSurveyForm id={r.id} questions={questions} />
            <form action={declineSurveyAction} className="border-t border-line pt-4">
              <input type="hidden" name="id" value={r.id} />
              <Button type="submit" variant="ghost" size="sm">{t("feedback.decline")}</Button>
            </form>
          </>
        )}
      </CardBody></Card>
    </>
  );
}
