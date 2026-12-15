import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { isoDateInTz } from "@/lib/training-schedule";
import { requestTime } from "@/lib/time";
import { PageHeader } from "@/components/ui/feedback";
import { RunningPlanView } from "@/components/running/views";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("runningPlan");

export default async function ClientRunningPlanPage({ params, searchParams }: PageProps<"/app/kunden/[id]/laufen/plan">) {
  const { permissions } = await requirePermission("progress.view");
  const { id } = await params;
  const sp = await searchParams;
  const { t } = await getT();
  const supabase = await createClient();
  const { data: client } = await supabase.from("clients").select("id, first_name, last_name").eq("id", id).maybeSingle();
  if (!client) notFound();
  const name = `${client.first_name} ${client.last_name ?? ""}`.trim();
  const today = isoDateInTz(new Date(requestTime()));
  return (
    <div className="mx-auto max-w-3xl">
      <Link href={`/app/kunden/${id}/laufen`} className="mb-2 inline-block text-sm text-fg-2 hover:text-fg">← {t("running.coachTitle", { name })}</Link>
      <PageHeader title={t("running.plan.title")} />
      <RunningPlanView clientId={id} mode="coach" basePath={`/app/kunden/${id}/laufen`} today={today} edit={sp.bearbeiten === "1"} canEdit={permissions.has("training.manage")} />
    </div>
  );
}
