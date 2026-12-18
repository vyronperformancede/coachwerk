import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { pageMetadata } from "@/lib/page-meta";
import { PageHeader } from "@/components/ui/feedback";
import { QuestionBox } from "@/components/coach-tools/question-box";

export const generateMetadata = () => pageMetadata("questions");

/** M12: Fragen-Kiste des Kunden (nur mit Coach). */
export default async function QuestionsPage() {
  const { membership, clientId } = await requireClient();
  if (membership.kind === "personal") redirect("/kunde");
  const { t } = await getT();
  const supabase = await createClient();
  const { data } = await supabase.from("client_questions").select("id, body, topic, status, answer, created_at, answered_at")
    .eq("client_id", clientId).order("status").order("created_at", { ascending: false }).limit(60);
  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-20 lg:pb-0">
      <PageHeader title={t("coachTools.questions.title")} description={t("coachTools.questions.lead")} />
      <QuestionBox rows={data ?? []} />
    </div>
  );
}
