import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { isoDateInTz } from "@/lib/training-schedule";
import { requestTime } from "@/lib/time";
import { WeeklyReportView } from "@/components/reports/weekly-report";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("report");

export default async function ClientReportDetail({ params }: PageProps<"/kunde/berichte/[id]">) {
  const { clientId, firstName } = await requireClient();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { t } = await getT();
  const supabase = await createClient();
  const { data: r } = await supabase.from("client_reports").select("id, title, intro, coach_comment, sections, period_from, period_to, data, read_at")
    .eq("id", id).eq("client_id", clientId).eq("status", "sent").maybeSingle();
  if (!r) notFound();
  if (!r.read_at) await supabase.from("client_reports").update({ read_at: new Date().toISOString() }).eq("id", id);
  return (
    <>
      <Link href="/kunde/berichte" className="mb-2 inline-block text-sm text-fg-2 hover:text-fg print:hidden">← {t("weeklyReports.clientTitle")}</Link>
      <WeeklyReportView row={r} name={firstName} progressPath="/kunde/fortschritt" today={isoDateInTz(new Date(requestTime()))} />
    </>
  );
}
