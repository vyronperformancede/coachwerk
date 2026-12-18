import Link from "next/link";
import { AlarmClock, AlertTriangle, CalendarClock, ClipboardCheck, Dumbbell, Euro, ListChecks, MessageCircle, PauseCircle, Plus, Receipt, UserMinus, UserPlus, Users } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate, formatMoney, formatNumber } from "@/i18n/format";
import { loadTodayList } from "@/server/today-list";
import { TodayListCard } from "@/components/coach-tools/today-list-card";
import { PANEL_WIDGETS, PERIODS, STAT_WIDGETS, resolveWidgets, type WidgetKey } from "@/lib/dashboard-widgets";
import { DashboardCustomizer } from "./dashboard-customizer";
import { createClient } from "@/lib/supabase/server";
import { loadUnreadTotal } from "@/server/messaging";
import { loadOrgTz, loadUpcoming } from "@/server/calendar";
import { AppointmentCard } from "@/components/calendar/appointment-card";
import { getProfile, requireStaff } from "@/server/auth";
import { loadCoachDiscoveries } from "@/server/discovery";
import { DiscoveryCard } from "@/components/discovery/discovery-card";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge, EmptyState, StatCard } from "@/components/ui/feedback";
import { loadChurnRadar } from "@/server/churn-radar";
import { loadRevenueCockpit } from "@/server/revenue-cockpit";
import { loadEntitlements } from "@/server/billing";
import { reasonParams } from "@/lib/churn-radar";
import type { MessageKey } from "@/i18n/translate";
import { ButtonLink } from "@/components/ui/button";
import { dayInTz } from "@/lib/calendar";
import { ClientStatusBadge } from "@/components/clients/status-badge";
import { requestTime } from "@/lib/time";
import { SetupProgress } from "./setup-progress";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("dashboard");

interface Stats { active: number; new30: number; inactive: number; onboarding: number; ending30: number; followUps: number; openTasks: number; overdueTasks: number }
interface Extra { openCheckins: number; overdueCheckins: number; reviewCheckins: number; sessions: number; sessionsToday: number; newClients: number; cancellations: number; revenueCents: number; openPayments: number; failedPayments: number; canSeePayments: boolean }

export default async function DashboardPage({ searchParams }: PageProps<"/app">) {
  const { membership, permissions } = await requireStaff();
  const profile = await getProfile();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const now = requestTime();
  const today = new Date(now).toISOString().slice(0, 10);
  const in30 = new Date(now + 30 * 86_400_000).toISOString().slice(0, 10);

  const sp = await searchParams;
  const days = PERIODS.find((d) => String(d) === sp.zeitraum) ?? 30;
  const [{ data: statsRaw }, { data: extraRaw }, { data: recent }, { data: ending }] = await Promise.all([
    supabase.rpc("coach_dashboard_stats", { p_org: membership.organizationId }),
    supabase.rpc("coach_dashboard_extra", { p_org: membership.organizationId, p_days: days }),
    supabase.from("clients").select("id, first_name, last_name, status, created_at").eq("organization_id", membership.organizationId)
      .neq("status", "archived").order("created_at", { ascending: false }).limit(5),
    supabase.from("clients").select("id, first_name, last_name, coaching_end").eq("organization_id", membership.organizationId)
      .eq("status", "active").gte("coaching_end", today).lte("coaching_end", in30).order("coaching_end").limit(5),
  ]);
  const s = (statsRaw ?? {}) as unknown as Stats;
  const x = (extraRaw ?? {}) as unknown as Extra;
  const [unread, appointments, tz, entitlements] = await Promise.all([
    permissions.has("messages.use") ? loadUnreadTotal() : Promise.resolve(0),
    permissions.has("calendar.manage") ? loadUpcoming(5, { hostId: profile?.id }) : Promise.resolve([]),
    loadOrgTz(membership.organizationId),
    loadEntitlements(membership.organizationId),
  ]);
  const denied = sp.denied === "1";
  // Laufende Urlaubsvertretung der angemeldeten Person (RLS: nur beteiligte Personen/Teamleitung)
  const { data: myCover } = await supabase.from("coach_substitutions").select("ends_at, organization_members!coach_substitutions_absent_member_id_fkey(profiles(full_name))")
    .eq("substitute_member_id", membership.memberId).is("cancelled_at", null).lte("starts_at", new Date(now).toISOString()).gt("ends_at", new Date(now).toISOString())
    .order("ends_at").limit(1).maybeSingle();
  const firstName = (profile?.full_name || "").split(" ")[0];

  // Widgets: nur, was die Person nutzen darf; Anordnung pro Profil
  const allowed = (k: WidgetKey) =>
    k === "unread" ? permissions.has("messages.use")
    : k === "appointments" ? permissions.has("calendar.manage")
    : ["openCheckins", "overdueCheckins", "reviewCheckins"].includes(k) ? permissions.has("checkins.manage")
    : ["revenue", "openPayments", "failedPayments"].includes(k) ? Boolean(x.canSeePayments)
    : k === "churnRadar" ? permissions.has("clients.manage")
    : k === "revenueCockpit" ? Boolean(x.canSeePayments) && Boolean(entitlements?.features.includes("finance"))
    : true;
  const available = [...STAT_WIDGETS, ...PANEL_WIDGETS].filter(allowed);
  const active = resolveWidgets(profile?.dashboard_widgets).filter(allowed);
  const period = t("dashboard.periodDays", { days });
  const stat: Record<(typeof STAT_WIDGETS)[number], { value: React.ReactNode; icon: React.ReactNode; href?: string; hint?: string }> = {
    active: { value: s.active ?? 0, icon: <Users className="size-4" />, href: "/app/kunden?status=active" },
    newClients: { value: x.newClients ?? 0, icon: <UserPlus className="size-4" />, hint: period },
    inactive: { value: s.inactive ?? 0, icon: <PauseCircle className="size-4" />, href: "/app/kunden?status=paused" },
    expiring: { value: s.ending30 ?? 0, icon: <CalendarClock className="size-4" /> },
    openCheckins: { value: x.openCheckins ?? 0, icon: <ClipboardCheck className="size-4" />, href: "/app/check-ins" },
    overdueCheckins: { value: x.overdueCheckins ?? 0, icon: <AlarmClock className="size-4" />, href: "/app/check-ins" },
    reviewCheckins: { value: x.reviewCheckins ?? 0, icon: <ClipboardCheck className="size-4" />, href: "/app/check-ins" },
    unread: { value: unread, icon: <MessageCircle className="size-4" />, href: "/app/nachrichten" },
    openTasks: { value: s.openTasks ?? 0, icon: <ListChecks className="size-4" />, href: "/app/aufgaben" },
    overdueTasks: { value: s.overdueTasks ?? 0, icon: <AlarmClock className="size-4" />, href: "/app/aufgaben" },
    followUps: { value: s.followUps ?? 0, icon: <CalendarClock className="size-4" /> },
    sessionsToday: { value: x.sessionsToday ?? 0, icon: <Dumbbell className="size-4" /> },
    sessions: { value: x.sessions ?? 0, icon: <Dumbbell className="size-4" />, hint: period },
    revenue: { value: formatMoney(x.revenueCents ?? 0, locale), icon: <Euro className="size-4" />, href: "/app/zahlungen", hint: period },
    openPayments: { value: x.openPayments ?? 0, icon: <Receipt className="size-4" />, href: "/app/zahlungen" },
    failedPayments: { value: x.failedPayments ?? 0, icon: <AlertTriangle className="size-4" />, href: "/app/zahlungen" },
    cancellations: { value: x.cancellations ?? 0, icon: <UserMinus className="size-4" />, hint: period },
  };
  const todayList = active.includes("todayList")
    ? await loadTodayList(membership.organizationId, dayInTz(new Date(now), tz), { checkins: permissions.has("checkins.manage"), clients: permissions.has("clients.manage") }).catch(() => null)
    : null;
  const radar = active.includes("churnRadar") ? (await loadChurnRadar(membership.organizationId)).filter((e) => e.level !== "low" && !e.contactedRecently) : [];
  const cockpit = active.includes("revenueCockpit") ? await loadRevenueCockpit(membership.organizationId).catch(() => null) : null;
  const statKeys = active.filter((k): k is (typeof STAT_WIDGETS)[number] => (STAT_WIDGETS as readonly string[]).includes(k));
  const panelKeys = active.filter((k): k is (typeof PANEL_WIDGETS)[number] => (PANEL_WIDGETS as readonly string[]).includes(k));

  const discoveries = await loadCoachDiscoveries(membership.organizationId, permissions).catch(() => []);

  return (
    <div className="space-y-6">
      {denied && <Alert tone="warning">{t("errors.forbidden")}</Alert>}
      {myCover && (
        <Alert tone="info">
          {t("substitution.dashboardBanner", {
            coach: myCover.organization_members?.profiles?.full_name || "–",
            to: formatDate(`${dayInTz(new Date(new Date(myCover.ends_at).getTime() - 1000), tz)}T12:00:00Z`, locale, "UTC"),
          })}{" "}
          <Link href="/app/vertretung" className="font-medium text-gold hover:underline">{t("substitution.dashboardLink")} →</Link>
        </Alert>
      )}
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
      <DiscoveryCard items={discoveries} audience="coach" />

      <nav aria-label={t("dashboard.period")} className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-fg-3">{t("dashboard.period")}:</span>
        {PERIODS.map((d) => (
          <Link key={d} href={d === 30 ? "/app" : `/app?zeitraum=${d}`} aria-current={d === days ? "page" : undefined}
            className={`rounded-full border px-3 py-1 ${d === days ? "border-gold text-gold" : "border-line text-fg-2 hover:text-gold"}`}>
            {t("dashboard.periodDays", { days: d })}
          </Link>
        ))}
      </nav>

      {statKeys.length > 0 && (
        <section aria-label={t("dashboard.kpis")} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {statKeys.map((k) => {
            const w = stat[k];
            const card = <StatCard label={t(`dashboard.widgets.${k}`)} value={w.value} icon={w.icon} hint={w.hint} />;
            return w.href ? <Link key={k} href={w.href} className="rounded-[var(--radius-card)] transition-colors hover:[&>div]:border-gold/50">{card}</Link> : <div key={k}>{card}</div>;
          })}
        </section>
      )}

      {todayList && <TodayListCard list={todayList} />}

      <div className="grid gap-6 lg:grid-cols-2">
        {panelKeys.includes("revenueCockpit") && cockpit && (
          <Card style={{ order: panelKeys.indexOf("revenueCockpit") }} data-testid="dashboard-revenue">
            <CardHeader title={t("revenue.widget.title")} action={<Link href="/app/umsatz" className="text-sm text-gold hover:text-gold-light">{t("revenue.widget.open")}</Link>} />
            <CardBody className="space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-sm text-fg-2">{t("revenue.kpi.thisMonth")}</span>
                <span className="text-lg font-semibold tabular-nums">{formatMoney(cockpit.paidThisMonthCents, locale, cockpit.currency)}</span>
              </div>
              <div>
                <p className="mb-1 text-xs text-fg-3">{t("revenue.widget.next")}</p>
                <ul className="space-y-1 text-sm">
                  {cockpit.forecast.map((m) => (
                    <li key={m.month} className="flex justify-between gap-3">
                      <span>{new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC" }).format(new Date(`${m.month}-01T00:00:00Z`))}</span>
                      <span className="tabular-nums">{formatMoney(m.securedCents + m.likelyCents, locale, cockpit.currency)}</span>
                    </li>
                  ))}
                </ul>
              </div>
              {cockpit.hints.length > 0 && (
                <Link href="/app/umsatz" className="inline-flex min-h-8 items-center text-sm text-gold hover:text-gold-light">{t("revenue.widget.actions", { count: cockpit.hints.length })}</Link>
              )}
            </CardBody>
          </Card>
        )}
        {panelKeys.includes("churnRadar") && (
          <Card style={{ order: panelKeys.indexOf("churnRadar") }} data-testid="dashboard-radar">
            <CardHeader title={t("churnRadar.widget.title")} action={<Link href="/app/kundenbindung" className="text-sm text-gold hover:text-gold-light">{t("churnRadar.widget.all")}</Link>} />
            {radar.length ? (
              <ul className="divide-y divide-line">
                {radar.slice(0, 5).map((e) => (
                  <li key={e.clientId}>
                    <Link href="/app/kundenbindung" className="flex min-h-12 items-center justify-between gap-3 px-5 py-2.5 hover:bg-surface-2">
                      <span className="min-w-0">
                        <span className="block truncate text-sm">{e.name}</span>
                        {e.reasons[0] && <span className="block truncate text-xs text-fg-3">{t(`churnRadar.reasons.${e.reasons[0].key}` as MessageKey, reasonParams(e.reasons[0].params, (n) => formatNumber(n, locale, 1)))}</span>}
                      </span>
                      <Badge tone={e.level === "high" ? "danger" : "warning"}>{t(`churnRadar.levelShort.${e.level}` as MessageKey)}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <CardBody><p className="text-sm text-fg-3">{t("churnRadar.widget.none")}</p></CardBody>}
          </Card>
        )}
        {panelKeys.includes("appointments") && (
          <Card style={{ order: panelKeys.indexOf("appointments") }}>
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
        {panelKeys.includes("recentClients") && <Card style={{ order: panelKeys.indexOf("recentClients") }}>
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
        </Card>}
        {panelKeys.includes("upcomingEnds") && <Card style={{ order: panelKeys.indexOf("upcomingEnds") }}>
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
        </Card>}
      </div>

      <DashboardCustomizer key={active.join(",")} active={active} available={available} />
    </div>
  );
}
