import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { Card, CardBody } from "@/components/ui/card";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { ReplyForm } from "@/components/support/support-forms";
import { TicketHeaderInfo, TicketThread } from "@/components/support/ticket-thread";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("support");

export default async function TicketPage({ params }: PageProps<"/app/support/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { user } = await requireStaff();
  const { t } = await getT();
  const supabase = await createClient();
  const { data: ticket } = await supabase.from("support_tickets").select("id, subject, category, priority, status, created_at").eq("id", id).eq("created_by", user.id).maybeSingle();
  if (!ticket) notFound();
  const { data: messages } = await supabase.from("support_messages").select("id, is_staff, body, created_at").eq("ticket_id", id).order("created_at");
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link href="/app/support" className="text-sm text-fg-2 hover:text-gold">← {t("support.title")}</Link>
      <PageHeader title={ticket.subject} />
      <TicketHeaderInfo ticket={ticket} />
      <TicketThread messages={messages ?? []} />
      {ticket.status === "closed" ? <Alert tone="info">{t("support.errors.closed")}</Alert> : <Card><CardBody><ReplyForm ticketId={ticket.id} /></CardBody></Card>}
    </div>
  );
}
