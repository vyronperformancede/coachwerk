import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { ProgressReport } from "@/components/progress/progress-report";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("progressReport");

export default async function ClientProgressReportPage({ params, searchParams }: PageProps<"/app/kunden/[id]/fortschritt/bericht">) {
  await requirePermission("progress.view");
  const { id } = await params;
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: client } = await supabase.from("clients").select("first_name, last_name, organization_id").eq("id", id).maybeSingle();
  if (!client) notFound();
  return <ProgressReport clientId={id} orgId={client.organization_id} name={`${client.first_name} ${client.last_name}`.trim()} range={sp.range as string | undefined} />;
}
