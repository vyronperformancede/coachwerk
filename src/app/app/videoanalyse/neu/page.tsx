import Link from "next/link";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { Card, CardBody } from "@/components/ui/card";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { NewAnalysisForm } from "@/components/video/upload-forms";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("newVideoAnalysis");

export default async function NewAnalysisPage({ searchParams }: PageProps<"/app/videoanalyse/neu">) {
  await requirePermission("training.manage");
  const sp = await searchParams;
  const { t } = await getT();
  const supabase = await createClient();
  const { data: clients } = await supabase.from("clients").select("id, first_name, last_name").in("status", ["active", "paused", "onboarding"]).is("archived_at", null).order("first_name").limit(1000);
  return (
    <>
      <Link href="/app/videos" className="mb-2 inline-block text-sm text-fg-2 hover:text-fg">← {t("videos.title")}</Link>
      <PageHeader title={t("videoAnalysis.new")} description={t("videoAnalysis.newHint")} />
      <Alert className="mb-4 max-w-xl">{t("videoAnalysis.disclaimer")}</Alert>
      <Card className="max-w-xl"><CardBody>
        <NewAnalysisForm clients={(clients ?? []).map((c) => ({ id: c.id, name: `${c.first_name} ${c.last_name ?? ""}`.trim() }))} defaultClientId={typeof sp.kunde === "string" ? sp.kunde : undefined} />
      </CardBody></Card>
    </>
  );
}
