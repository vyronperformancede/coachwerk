import type { Metadata } from "next";
import Link from "next/link";
import { AlarmClock, CalendarClock, ListChecks, MessageCircle, PauseCircle, Plus, UserPlus, Users } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { loadUnreadTotal } from "@/server/messaging";
import { loadOrgTz, loadUpcoming } from "@/server/calendar";
import { AppointmentCard } from "@/components/calendar/appointment-card";
import { getProfile, requireStaff } from "@/server/auth";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, EmptyState, StatCard } from "@/components/ui/feedback";
import { ButtonLink } from "@/components/ui/button";
import { ClientStatusBadge } from "@/components/clients/status-badge";
import { requestTime } from "@/lib/time";
import { SetupProgress } from "./setup-progress";

export const metadata: Metadata = { title: "Dashboard" };

interface Stats { active: number; new30: number; inactive: number; onboarding: number; ending30: number; followUps: number; openTasks: number; overdueTasks: number }

export default async function DashboardPage({ searchParams }: PageProps<"/app">) {
  const { membership, permissions } = await requireStaff();
  const profile = await getProfile();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const now = requestTime();
  const today = new Date(now).toISOString().slice(0, 10);
  const in30 = new Date(now + 30 * 86_400_000).toISOString().slice(0, 10);

  const [{ data: statsRaw }, { data: recent }, { data: ending }] = await Promise.all([
    supabase.rpc("coach_dashboard_stats", { p_org: membership.organizationId }),
    supabase.from("clients").select("id, first_name, last_name, status, created_at").eq("organization_id", membership.organizationId)
      .neq("status", "archived").order("created_at", { ascending: false }).limit(5),
    supabase.from("clients").select("id, first_name, last_name, coaching_end").eq("organization_id", membership.organizationId)
      .eq("status", "active").gte("coaching_end", today).lte("coaching_end", in30).order("coaching_end").limit(5),
  ]);
  const s = (statsRaw ?? {}) as unknown as Stats;
  const [unread, appointments, tz] = await Promise.all([
    permissions.has("messages.use") ? loadUnreadTotal() : Promise.resolve(0),
    permissions.has("calendar.manage") ? loadUpcoming(5, { hostId: profile?.id }) : Promise.resolve([]),
    loadOrgTz(membership.organizationId),
  ]);
  const denied = (await searchParams).denied === "1";
  const firstName = (profile?.full_name || "").split(" ")[0];

  return (
    <div className="space-y-6">
      {denied && <Alert tone="warning">{t("errors.forbidden")}</Alert>}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("dashboard.greeting", { name: firstName })}</h1>
          <p className="mt-1 text-sm text-fg-2">{t("dashboard.subtitle")}</p>
        </div>
        {permissions.has("clients.manage") && (
          <div className="flex flex-wrap gap-2" aria-label={t("dashboard.quickActions")}>
            <ButtonLink href="/app/kunden/neu"><UserPlus className="size-4" aria-hidden />{t("dashboard.addClient")}</ButtonLink>
            <ButtonLink href="/app/aufgaben" variant="secondary"><Plus className="size-4" aria-hidden />{t("dashboard.newTask")}</ButtonLink>
          </div>
        )}
      </div>

      {membership.role === "owner" && <SetupProgress orgId={membership.organizationId} />}

      <section aria-label="Kennzahlen" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label={t("dashboard.activeClients")} value={s.active ?? 0} icon={<Users className="size-4" />} />
        <StatCard label={t("dashboard.newClients")} value={s.new30 ?? 0} icon={<UserPlus className="size-4" />} />
        <StatCard label={t("dashboard.inactiveClients")} value={s.inactive ?? 0} icon={<PauseCircle className="size-4" />} />
        <StatCard label={t("dashboard.expiringContracts")} value={s.ending30 ?? 0} icon={<CalendarClock className="size-4" />} />
        <StatCard label={t("dashboard.openTasks")} value={s.openTasks ?? 0} icon={<ListChecks className="size-4" />} />
        <StatCard label={t("dashboard.overdueTasks")} value={s.overdueTasks ?? 0} icon={<AlarmClock className="size-4" />} />
        <StatCard label={t("dashboard.followUps")} value={s.followUps ?? 0} icon={<CalendarClock className="size-4" />} />
        {permissions.has("messages.use") && <StatCard label={t("dashboard.unreadMessages")} value={unread} icon={<MessageCircle className="size-4" />} />}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {permissions.has("calendar.manage") && (
          <Card>
            <CardHeader title={t("dashboard.upcomingAppointments")} action={<Link href="/app/kalender" className="text-sm text-gold hover:text-gold-light">{t("nav.calendar")}</Link>} />
            <CardBody>
              {appointments.length ? (
                <ul className="space-y-2">
                  {appointments.map((a) => <li key={a.id}><AppointmentCard a={a} href={`/app/kalender/${a.id}`} t={t} locale={locale} tz={tz} showDate /></li>)}
                </ul>
              ) : <p className="text-sm text-fg-3">{t("calendar.noUpcoming")}</p>}
            </CardBody>
          </Card>
        )}
        <Card>
          <CardHeader title={t("dashboard.recentClients")} action={<Link href="/app/kunden" className="text-sm text-gold hover:text-gold-light">{t("nav.clients")}</Link>} />
          {recent?.length ? (
            <ul className="divide-y divide-line">
              {recent.map((c) => (
                <li key={c.id}>
                  <Link href={`/app/kunden/${c.id}`} className="flex min-h-12 items-center justify-between gap-3 px-5 py-2.5 hover:bg-surface-2">
                    <span className="truncate text-sm">{c.first_name} {c.last_name}</span>
                    <ClientStatusBadge status={c.status} t={t} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <CardBody><EmptyState title={t("clients.emptyTitle")} text={t("clients.emptyText")} /></CardBody>
          )}
        </Card>
        <Card>
          <CardHeader title={t("dashboard.upcomingEnds")} />
          {ending?.length ? (
            <ul className="divide-y divide-line">
              {ending.map((c) => (
                <li key={c.id}>
                  <Link href={`/app/kunden/${c.id}`} className="flex min-h-12 items-center justify-between gap-3 px-5 py-2.5 hover:bg-surface-2">
                    <span className="truncate text-sm">{c.first_name} {c.last_name}</span>
                    <span className="text-sm tabular-nums text-fg-2">{formatDate(c.coaching_end!, locale)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <CardBody><p className="text-sm text-fg-3">{t("dashboard.noData")}</p></CardBody>
          )}
        </Card>
      </div>
    </div>
  );
}
