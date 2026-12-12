import Link from "next/link";
import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { NewTicketForm } from "@/components/support/support-forms";
import { statusTone } from "@/components/support/ticket-thread";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("support");

export default async function SupportPage() {
  const { user } = await requireStaff();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data } = await supabase.from("support_tickets").select("id, subject, status, category, last_reply_at, last_reply_by_staff")
    .eq("created_by", user.id).order("last_reply_at", { ascending: false }).limit(100);
  const tickets = data ?? [];
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t("support.title")} description={t("support.subtitle")} />
      <p className="text-sm text-fg-2">
        {t("support.selfHelp")} <Link href="/hilfe" className="text-gold underline underline-offset-2">{t("support.helpCenter")}</Link> · <Link href="/faq" className="text-gold underline underline-offset-2">FAQ</Link> · <Link href="/neuerungen" className="text-gold underline underline-offset-2">{t("support.changelog")}</Link>
      </p>
      <Card>
        <CardHeader title={t("support.myTickets")} />
        <CardBody>
          {tickets.length === 0 ? <EmptyState title={t("support.empty")} /> : (
            <ul className="divide-y divide-line">
              {tickets.map((tk) => (
                <li key={tk.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div>
                    <Link href={`/app/support/${tk.id}`} className="font-medium text-fg hover:text-gold">{tk.subject}</Link>
                    <p className="text-xs text-fg-3">{t(`support.categories.${tk.category}` as MessageKey)} · {formatDateTime(tk.last_reply_at, locale)}{tk.last_reply_by_staff ? ` · ${t("support.newReply")}` : ""}</p>
                  </div>
                  <Badge tone={statusTone[tk.status] ?? "neutral"}>{t(`support.statuses.${tk.status}` as MessageKey)}</Badge>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
      <Card>
        <CardHeader title={t("support.newTicket")} />
        <CardBody><NewTicketForm /></CardBody>
      </Card>
    </div>
  );
}
