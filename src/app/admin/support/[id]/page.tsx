import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requireSuperAdmin } from "@/server/auth";
import { Card, CardBody } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { ReplyForm, TicketAdminForm } from "@/components/support/support-forms";
import { TicketHeaderInfo, TicketThread } from "@/components/support/ticket-thread";
import { loadSupportAttachments } from "@/server/support-files";

export default async function AdminTicketPage({ params }: PageProps<"/admin/support/[id]">) {
  await requireSuperAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { t } = await getT();
  const supabase = await createClient();
  const { data: ticket } = await supabase.from("support_tickets").select("id, subject, category, priority, status, created_at, organization_id, organizations(name)").eq("id", id).maybeSingle();
  if (!ticket) notFound();
  const { data: messages } = await supabase.from("support_messages").select("id, is_staff, body, created_at").eq("ticket_id", id).order("created_at");
  const attachments = await loadSupportAttachments(supabase, id);
  const orgName = (ticket.organizations as unknown as { name: string } | null)?.name;
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link href="/admin/support" className="text-sm text-fg-2 hover:text-gold">← {t("admin.support.title")}</Link>
      <PageHeader title={ticket.subject} description={orgName ? t("admin.support.org", { org: orgName }) : undefined} />
      <TicketHeaderInfo ticket={ticket} />
      <Card><CardBody><TicketAdminForm ticketId={ticket.id} status={ticket.status} priority={ticket.priority} /></CardBody></Card>
      <TicketThread messages={messages ?? []} attachments={attachments} />
      <Card><CardBody><ReplyForm ticketId={ticket.id} admin /></CardBody></Card>
    </div>
  );
}
