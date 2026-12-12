import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { PageHeader } from "@/components/ui/feedback";
import { ProgressView } from "@/components/progress/progress-view";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("progress");

export default async function ClientProgressPage({ params, searchParams }: PageProps<"/app/kunden/[id]/fortschritt">) {
  const { permissions } = await requirePermission("progress.view");
  const { id } = await params;
  const sp = await searchParams;
  const { t } = await getT();
  const supabase = await createClient();
  const { data: client } = await supabase.from("clients").select("id, first_name, last_name, organization_id").eq("id", id).maybeSingle();
  if (!client) notFound();
  const canEdit = permissions.has("clients.manage") || permissions.has("checkins.manage");
  return (
    <>
      <Link href={`/app/kunden/${id}`} className="mb-2 inline-block text-sm text-fg-2 hover:text-fg">← {client.first_name} {client.last_name}</Link>
      <PageHeader title={t("progress.clientTitle", { name: `${client.first_name} ${client.last_name}`.trim() })} description={t("progress.subtitle")} />
      <ProgressView clientId={id} orgId={client.organization_id} mode="coach" basePath={`/app/kunden/${id}/fortschritt`} reportPath={`/app/kunden/${id}/fortschritt/bericht`}
        params={{ metric: sp.metric as string | undefined, range: sp.range as string | undefined, gran: sp.gran as string | undefined }} canEdit={canEdit} canDefine={canEdit} />
    </>
  );
}
