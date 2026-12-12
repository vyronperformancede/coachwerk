import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { loadOrgFeatures } from "@/server/billing";
import { clientPeriodFor, loadClientReport } from "@/server/reporting";
import { ClientReport } from "@/components/reports/client-report";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("myReport");

export default async function OwnReportPage({ searchParams }: PageProps<"/kunde/bericht">) {
  const { clientId, membership } = await requireClient();
  if (!(await loadOrgFeatures(membership.organizationId)).has("reports")) redirect("/kunde");
  const { t } = await getT();
  const supabase = await createClient();
  const { data: client } = await supabase.from("clients").select("first_name, last_name, coaching_start, created_at").eq("id", clientId).single();
  const period = await clientPeriodFor(membership.organizationId, client!, await searchParams);
  const report = await loadClientReport(clientId, period.from, period.to);
  return <ClientReport report={report} name={`${client!.first_name} ${client!.last_name}`.trim()} title={t("reports.client.ownTitle")} basePath="/kunde/bericht" progressPath="/kunde/fortschritt/bericht" period={period} />;
}
