import Link from "next/link";
import { CalendarFeedCard } from "@/components/coach-tools/calendar-feed-card";
import { createClient } from "@/lib/supabase/server";
import { CalendarPlus, ChevronLeft, ChevronRight, Download, Settings2 } from "lucide-react";
import { getT } from "@/i18n/server";
import { requirePermission } from "@/server/auth";
import { loadAppointmentsBetween, loadOrgTz } from "@/server/calendar";
import { Card } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/feedback";
import { cn } from "@/components/ui/cn";
import { AppointmentCard } from "@/components/calendar/appointment-card";
import { addDaysIso, dayInTz, mondayOf, zonedToUtc } from "@/lib/calendar";
import { requestTime } from "@/lib/time";
import { intlTag } from "@/i18n/config";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("calendar");

export default async function CalendarPage({ searchParams }: PageProps<"/app/kalender">) {
  const { user, membership, permissions } = await requirePermission("calendar.manage");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const tz = await loadOrgTz(membership.organizationId);
  const today = dayInTz(new Date(requestTime()), tz);
  const week = mondayOf(typeof sp.w === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.w) ? sp.w : today);
  const showAll = sp.alle === "1" && permissions.has("organization.manage");
  const showCancelled = sp.abgesagt === "1";
  const from = zonedToUtc(`${week}T00:00`, tz)!;
  const to = zonedToUtc(`${addDaysIso(week, 7)}T00:00`, tz)!;
  const appts = await loadAppointmentsBetween(from.toISOString(), to.toISOString(), { hostId: showAll ? undefined : user.id, includeCancelled: showCancelled });
  const days = Array.from({ length: 7 }, (_, i) => addDaysIso(week, i));
  const tag = intlTag(locale);
  const dayLabel = (iso: string) => new Intl.DateTimeFormat(tag, { weekday: "long", day: "2-digit", month: "2-digit", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));
  const short = (iso: string) => new Intl.DateTimeFormat(tag, { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));
  const qs = (w: string) => `/app/kalender?w=${w}${showAll ? "&alle=1" : ""}${showCancelled ? "&abgesagt=1" : ""}`;

  const { data: feed } = await (await createClient()).from("calendar_feeds").select("created_at").maybeSingle();
  return (
    <>
      <PageHeader title={t("calendar.title")} description={t("calendar.subtitle")}
        actions={
          <>
            <ButtonLink href="/app/kalender/einstellungen" variant="secondary"><Settings2 className="size-4" aria-hidden />{t("calendar.settingsLink")}</ButtonLink>
            <ButtonLink href="/app/kalender/neu"><CalendarPlus className="size-4" aria-hidden />{t("calendar.newAppointment")}</ButtonLink>
          </>
        } />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Link href={qs(addDaysIso(week, -7))} className="flex size-11 items-center justify-center rounded-lg border border-line text-fg-2 hover:text-fg">
          <ChevronLeft className="size-4" aria-hidden /><span className="sr-only">{t("calendar.prevWeek")}</span>
        </Link>
        <Link href={qs(mondayOf(today))} className="flex h-11 items-center rounded-lg border border-line px-3 text-sm hover:border-gold/60">{t("calendar.today")}</Link>
        <Link href={qs(addDaysIso(week, 7))} className="flex size-11 items-center justify-center rounded-lg border border-line text-fg-2 hover:text-fg">
          <ChevronRight className="size-4" aria-hidden /><span className="sr-only">{t("calendar.nextWeek")}</span>
        </Link>
        <h2 className="ml-2 text-sm font-medium">{t("calendar.weekOf", { from: short(week), to: short(addDaysIso(week, 6)) })}</h2>
        <span className="ml-auto flex flex-wrap gap-3 text-sm">
          <Link href={`/app/kalender?w=${week}${showAll ? "&alle=1" : ""}${showCancelled ? "" : "&abgesagt=1"}`} className="text-gold hover:underline">
            {showCancelled ? t("calendar.hideCancelled") : t("calendar.showCancelled")}
          </Link>
          <a href="/api/calendar/ics" className="inline-flex items-center gap-1 text-gold hover:underline"><Download className="size-3.5" aria-hidden />{t("calendar.downloadAll")}</a>
        </span>
      </div>
      <div className="grid gap-3 lg:grid-cols-7">
        {days.map((d) => {
          const list = appts.filter((a) => dayInTz(new Date(a.starts_at), tz) === d);
          return (
            <Card key={d} className={cn("min-h-28 p-2", d === today && "border-gold/60")} aria-label={dayLabel(d)}>
              <h3 className={cn("mb-2 px-1 text-xs font-medium uppercase tracking-wider", d === today ? "text-gold" : "text-fg-3")}>{dayLabel(d)}</h3>
              {list.length === 0 ? <p className="px-1 text-xs text-fg-3">{t("calendar.noAppointments")}</p> : (
                <ul className="space-y-1.5">
                  {list.map((a) => <li key={a.id}><AppointmentCard a={a} href={`/app/kalender/${a.id}`} t={t} locale={locale} tz={tz} /></li>)}
                </ul>
              )}
            </Card>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-fg-3">{t("calendar.timezoneNote", { tz })}</p>
      <div className="mt-6 max-w-2xl"><CalendarFeedCard activeSince={feed?.created_at ?? null} /></div>
    </>
  );
}
