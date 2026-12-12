import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { requireFeature } from "@/server/billing";
import { clientPeriodFor, loadClientReport } from "@/server/reporting";
import { ClientReport } from "@/components/reports/client-report";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("clientReport");

export default async function ClientReportPage({ params, searchParams }: PageProps<"/app/kunden/[id]/bericht">) {
  await requireFeature("reports");
  await requirePermission("progress.view");
  const { id } = await params;
  const { t } = await getT();
  const supabase = await createClient();
  const { data: client } = await supabase.from("clients").select("first_name, last_name, organization_id, coaching_start, created_at").eq("id", id).maybeSingle();
  if (!client) notFound();
  const period = await clientPeriodFor(client.organization_id, client, await searchParams);
  const report = await loadClientReport(id, period.from, period.to);
  const name = `${client.first_name} ${client.last_name}`.trim();
  return <ClientReport report={report} name={name} title={t("reports.client.title")} basePath={`/app/kunden/${id}/bericht`} progressPath={`/app/kunden/${id}/fortschritt/bericht`} period={period} />;
}
