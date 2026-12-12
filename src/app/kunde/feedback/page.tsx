import Link from "next/link";
import { MessageSquareHeart } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { Card } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("feedback");

export default async function ClientFeedbackPage() {
  const { clientId } = await requireClient();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data: rows } = await supabase.from("survey_requests").select("id, title, sent_at, responded_at, declined_at")
    .eq("client_id", clientId).order("sent_at", { ascending: false }).limit(100);
  return (
    <>
      <PageHeader title={t("feedback.title")} description={t("feedback.subtitle")} />
      {!rows?.length ? <EmptyState icon={<MessageSquareHeart className="size-6" aria-hidden />} title={t("feedback.empty")} /> : (
        <Card><ul className="divide-y divide-line">
          {rows.map((r) => (
            <li key={r.id}><Link href={`/kunde/feedback/${r.id}`} className="flex min-h-14 items-center justify-between gap-3 px-4 py-3 hover:bg-surface-2">
              <span><span className="block font-medium">{r.title}</span><span className="text-sm text-fg-3">{formatDate(r.sent_at, locale)}</span></span>
              {r.responded_at ? <Badge tone="success">{t("feedback.thanks")}</Badge> : r.declined_at ? <Badge>{t("feedback.declined")}</Badge> : <Badge tone="gold">{t("feedback.open")}</Badge>}
            </Link></li>
          ))}
        </ul></Card>
      )}
    </>
  );
}
