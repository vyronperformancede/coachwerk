import Link from "next/link";
import { FileText } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { Card } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("reports");

export default async function ClientReportsPage() {
  const { clientId } = await requireClient();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data: rows } = await supabase.from("client_reports").select("id, title, period_from, period_to, sent_at, read_at")
    .eq("client_id", clientId).eq("status", "sent").order("sent_at", { ascending: false }).limit(100);
  return (
    <>
      <PageHeader title={t("weeklyReports.clientTitle")} description={t("weeklyReports.clientSubtitle")} />
      {!rows?.length ? <EmptyState icon={<FileText className="size-6" aria-hidden />} title={t("weeklyReports.clientEmpty")} /> : (
        <Card><ul className="divide-y divide-line">
          {rows.map((r) => (
            <li key={r.id}><Link href={`/kunde/berichte/${r.id}`} className="flex min-h-14 items-center justify-between gap-3 px-4 py-3 hover:bg-surface-2">
              <span><span className="block font-medium">{r.title}</span><span className="text-sm text-fg-3">{formatDate(r.period_from, locale)} – {formatDate(r.period_to, locale)}</span></span>
              {!r.read_at && <Badge tone="gold">{t("weeklyReports.new")}</Badge>}
            </Link></li>
          ))}
        </ul></Card>
      )}
    </>
  );
}
