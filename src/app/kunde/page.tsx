import type { Metadata } from "next";
import Link from "next/link";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { getActiveMembership, getProfile } from "@/server/auth";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { ClientTaskList } from "./task-list";
import { loadOrgTz, loadUpcoming } from "@/server/calendar";
import { loadUnreadTotal } from "@/server/messaging";
import { AppointmentCard } from "@/components/calendar/appointment-card";

export const metadata: Metadata = { title: "Start" };

export default async function ClientHome() {
  const { t, locale } = await getT();
  const membership = await getActiveMembership("client");
  const profile = await getProfile();
  if (!membership) return <Alert tone="info">{t("client.noOrg")}</Alert>;
  const supabase = await createClient();
  const { data: me } = await supabase.from("clients").select("id").eq("organization_id", membership.organizationId).eq("user_id", profile!.id).maybeSingle();
  if (me) await supabase.rpc("sync_due_checkins", { p_client: me.id });
  const [{ data: tasks }, { data: notes }, { data: openCheckins }, { data: pendingContract }] = me
    ? await Promise.all([
        supabase.from("tasks").select("id, title, status, due_at").eq("client_id", me.id).eq("audience", "client").order("status").order("due_at", { nullsFirst: false }).limit(20),
        supabase.from("client_notes").select("id, body, created_at").eq("client_id", me.id).eq("visibility", "shared").order("created_at", { ascending: false }).limit(5),
        supabase.from("checkins").select("id, title, due_date").eq("client_id", me.id).eq("status", "open").order("due_date").limit(3),
        supabase.from("coaching_contracts").select("id").eq("client_id", me.id).eq("status", "pending").limit(1).maybeSingle(),
      ])
    : [{ data: [] }, { data: [] }, { data: [] }, { data: null }];
  const firstName = (profile?.full_name || "").split(" ")[0];
  const [nextAppts, unread, tz] = me
    ? await Promise.all([loadUpcoming(1, { clientId: me.id }), loadUnreadTotal(), loadOrgTz(membership.organizationId)])
    : [[], 0, "Europe/Berlin"] as const;
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("client.welcome", { name: firstName })}</h1>
        <p className="mt-1 text-sm text-fg-2">{t("client.yourCoach", { org: membership.organizationName })}</p>
      </div>
      {pendingContract && (
        <Link href={`/kunde/vertrag/${pendingContract.id}`} className="flex min-h-12 items-center rounded-[var(--radius-card)] border border-warning/40 bg-warning/10 px-5 py-3 text-sm hover:border-warning">
          {t("contracts.client.pending")}
        </Link>
      )}
      {unread > 0 && (
        <Link href="/kunde/nachrichten" className="flex min-h-12 items-center justify-between rounded-[var(--radius-card)] border border-gold/40 bg-gold/10 px-5 py-3 text-sm hover:border-gold">
          <span>{t("dashboard.unreadMessages")}</span>
          <span className="font-semibold text-gold">{unread}</span>
        </Link>
      )}
      {nextAppts.length > 0 && (
        <Card>
          <CardHeader title={t("calendar.nextAppointment")} />
          <CardBody><AppointmentCard a={nextAppts[0]} href="/kunde/kalender" t={t} locale={locale} tz={tz} showDate showClient={false} /></CardBody>
        </Card>
      )}
      {!!openCheckins?.length && (
        <Card>
          <CardHeader title={t("checkinClient.open")} />
          <ul className="divide-y divide-line">
            {openCheckins.map((c) => (
              <li key={c.id}>
                <Link href={`/kunde/check-ins/${c.id}`} className="flex min-h-12 items-center justify-between gap-3 px-5 py-2.5 hover:bg-surface-2">
                  <span className="truncate text-sm">{c.title}</span>
                  <span className="text-sm text-gold">{t("checkinClient.start")}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card>
        <CardHeader title={t("client.openTasks")} />
        <CardBody>{tasks?.length ? <ClientTaskList tasks={tasks} /> : <EmptyState title={t("client.noTasks")} />}</CardBody>
      </Card>
      {notes && notes.length > 0 && (
        <Card>
          <CardHeader title={t("client.coachNotes")} />
          <ul className="divide-y divide-line">
            {notes.map((n) => (
              <li key={n.id} className="px-5 py-3">
                <p className="text-xs text-fg-3">{formatDate(n.created_at, locale)}</p>
                <p className="mt-1 whitespace-pre-wrap text-sm">{n.body}</p>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
