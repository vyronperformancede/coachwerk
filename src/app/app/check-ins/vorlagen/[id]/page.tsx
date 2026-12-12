import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { PageHeader } from "@/components/ui/feedback";
import type { Question, QuestionConfig } from "@/lib/checkins/questions";
import { TemplateEditor } from "../template-editor";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("checkinTemplate");

export default async function EditTemplatePage({ params }: PageProps<"/app/check-ins/vorlagen/[id]">) {
  await requirePermission("checkins.manage");
  const { id } = await params;
  const { t } = await getT();
  const supabase = await createClient();
  const { data: tpl } = await supabase.from("checkin_templates")
    .select("id, name, description, checkin_questions(key, kind, label, help, required, config, metric_key, position)")
    .eq("id", id).maybeSingle();
  if (!tpl) notFound();
  const questions: Question[] = [...(tpl.checkin_questions ?? [])].sort((a, b) => a.position - b.position).map((q) => ({
    key: q.key, kind: q.kind, label: q.label, help: q.help, required: q.required, config: q.config as QuestionConfig, metric_key: q.metric_key,
  }));
  return (
    <>
      <Link href="/app/check-ins?tab=templates" className="mb-2 inline-block text-sm text-fg-2 hover:text-fg">← {t("checkins.tabTemplates")}</Link>
      <PageHeader title={tpl.name} />
      <TemplateEditor id={tpl.id} name={tpl.name} description={tpl.description ?? ""} questions={questions} />
    </>
  );
}
