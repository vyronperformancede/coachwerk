import Link from "next/link";
import { CalendarClock, MapPin, ScanLine } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { loadHosts, loadOrgTz } from "@/server/calendar";
import { MAX_REPEAT_WEEKS } from "@/lib/studio";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { ActionForm } from "@/components/ui/action-form";
import { buttonClasses } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { createClassAction } from "./actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("studio");

export default async function StudioPage({ searchParams }: PageProps<"/app/studio">) {
  const { membership, permissions } = await requirePermission("studio.checkin");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const supabase = await createClient();
  const org = membership.organizationId;
  const now = new Date();
  const until = new Date(now.getTime() + 14 * 86_400_000);
  const { data: locations } = await supabase.from("locations").select("id, name, is_active").eq("organization_id", org).order("name");
  const loc = typeof sp.standort === "string" && (locations ?? []).some((l) => l.id === sp.standort) ? sp.standort : "";
  let q = supabase.from("studio_classes").select("id, title, starts_at, ends_at, capacity, cancelled_at, location_id, locations(name), location_rooms(name), class_bookings(status)")
    .eq("organization_id", org).gte("ends_at", now.toISOString()).lte("starts_at", until.toISOString()).order("starts_at").limit(200);
  if (loc) q = q.eq("location_id", loc);
  const canManage = permissions.has("studio.manage");
  const [{ data: classes }, { data: rooms }, hosts, tz, stats] = await Promise.all([
    q,
    canManage ? supabase.from("location_rooms").select("id, name, location_id, capacity").eq("organization_id", org).order("name") : Promise.resolve({ data: [] }),
    canManage ? loadHosts(org) : Promise.resolve([]),
    loadOrgTz(org),
    permissions.has("reports.view") ? supabase.rpc("studio_stats", { p_org: org, p_days: 30 }) : Promise.resolve({ data: null }),
  ]);
  const activeLocations = (locations ?? []).filter((l) => l.is_active);
  return (
    <div className="space-y-6">
      <PageHeader title={t("studio.title")} description={t("studio.subtitle")} actions={
        <div className="flex flex-wrap gap-2">
          <Link href="/app/studio/scanner" className={buttonClasses()}><ScanLine className="size-4" aria-hidden />{t("studio.scanner")}</Link>
          {canManage && <Link href="/app/studio/standorte" className={buttonClasses("secondary")}><MapPin className="size-4" aria-hidden />{t("studio.locations")}</Link>}
        </div>
      } />
      {!locations?.length ? (
        <EmptyState icon={<MapPin className="size-6" aria-hidden />} title={t("studio.noLocations")} text={t("studio.noLocationsText")}
          action={canManage ? <Link href="/app/studio/standorte" className={buttonClasses()}>{t("studio.addLocation")}</Link> : undefined} />
      ) : (
        <>
          <form className="flex flex-wrap items-end gap-2">
            <div className="min-w-48"><Field label={t("studio.filterLocation")}>{(p) => (
              <Select {...p} name="standort" defaultValue={loc}><option value="">{t("studio.allLocations")}</option>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select>
            )}</Field></div>
            <button type="submit" className={buttonClasses("secondary")}>{t("studio.filter")}</button>
          </form>

          <Card>
            <CardHeader title={t("studio.schedule")} description={t("studio.scheduleHint")} />
            <CardBody>
              {!classes?.length ? <p className="text-sm text-fg-3">{t("studio.noClasses")}</p> : (
                <ul className="divide-y divide-line" data-testid="studio-schedule">
                  {classes.map((c) => {
                    const booked = (c.class_bookings as { status: string }[]).filter((b) => b.status === "booked" || b.status === "attended").length;
                    const waiting = (c.class_bookings as { status: string }[]).filter((b) => b.status === "waitlist").length;
                    return (
                      <li key={c.id}>
                        <Link href={`/app/studio/${c.id}`} className="flex min-h-11 flex-wrap items-center justify-between gap-2 py-2 hover:text-gold">
                          <span><span className="font-medium">{c.title}</span> <span className="text-sm text-fg-3">{formatDateTime(c.starts_at, locale, tz)} · {(c.locations as unknown as { name: string } | null)?.name}{c.location_rooms ? ` · ${(c.location_rooms as unknown as { name: string }).name}` : ""}</span></span>
                          {c.cancelled_at ? <Badge tone="danger">{t("studio.cancelled")}</Badge> : <Badge tone={booked >= c.capacity ? "warning" : "neutral"}>{t("studio.spots", { booked, capacity: c.capacity })}{waiting ? ` · ${t("studio.waiting", { n: waiting })}` : ""}</Badge>}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardBody>
          </Card>

          {canManage && activeLocations.length > 0 && (
            <Card>
              <CardHeader title={t("studio.newClass")} />
              <CardBody>
                <ActionForm action={createClassAction} submitLabel={t("studio.createClass")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={t("studio.fields.title")}>{(p) => <Input {...p} name="title" required maxLength={120} />}</Field>
                    <Field label={t("studio.fields.location")}>{(p) => <Select {...p} name="location_id" required defaultValue={loc || activeLocations[0].id}>{activeLocations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select>}</Field>
                    <Field label={t("studio.fields.room")} optionalLabel={t("common.optional")}>{(p) => (
                      <Select {...p} name="room_id" defaultValue=""><option value="">{t("studio.fields.noRoom")}</option>
                        {(rooms ?? []).map((r) => <option key={r.id} value={r.id}>{(locations.find((l) => l.id === r.location_id)?.name ?? "")} · {r.name}{r.capacity ? ` (${r.capacity})` : ""}</option>)}</Select>
                    )}</Field>
                    <Field label={t("studio.fields.trainer")} optionalLabel={t("common.optional")}>{(p) => (
                      <Select {...p} name="trainer_user_id" defaultValue=""><option value="">{t("studio.fields.noTrainer")}</option>{hosts.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</Select>
                    )}</Field>
                    <Field label={t("studio.fields.start")} hint={t("studio.fields.tzHint", { tz })}>{(p) => <Input {...p} name="start" type="datetime-local" required />}</Field>
                    <Field label={t("studio.fields.duration")}>{(p) => <Input {...p} name="duration" type="number" min={10} max={720} defaultValue={60} required />}</Field>
                    <Field label={t("studio.fields.capacity")}>{(p) => <Input {...p} name="capacity" type="number" min={1} max={500} defaultValue={12} required />}</Field>
                    <Field label={t("studio.fields.cancelHours")}>{(p) => <Input {...p} name="cancel_hours" type="number" min={0} max={168} defaultValue={2} required />}</Field>
                    <Field label={t("studio.fields.weeks")} hint={t("studio.fields.weeksHint", { max: MAX_REPEAT_WEEKS })}>{(p) => <Input {...p} name="weeks" type="number" min={1} max={MAX_REPEAT_WEEKS} defaultValue={1} required />}</Field>
                  </div>
                  <Field label={t("studio.fields.description")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="description" rows={3} maxLength={2000} />}</Field>
                  <Checkbox name="waitlist" defaultChecked label={t("studio.fields.waitlist")} />
                </ActionForm>
              </CardBody>
            </Card>
          )}

          {stats.data && (stats.data as unknown[]).length > 0 && (
            <Card>
              <CardHeader title={t("studio.stats")} description={t("studio.statsHint")} />
              <CardBody className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-fg-3"><tr><th className="py-2 pr-3 font-medium">{t("studio.fields.location")}</th><th className="pr-3 font-medium">{t("studio.visits")}</th><th className="pr-3 font-medium">{t("studio.uniqueClients")}</th><th className="pr-3 font-medium">{t("studio.classesHeld")}</th><th className="pr-3 font-medium">{t("studio.attendance")}</th><th className="font-medium">{t("studio.noShows")}</th></tr></thead>
                  <tbody className="divide-y divide-line">
                    {(stats.data as { location_id: string; location_name: string; visits: number; unique_clients: number; classes: number; booked: number; attended: number; no_show: number }[]).map((r) => (
                      <tr key={r.location_id}><td className="py-2 pr-3">{r.location_name}</td><td className="pr-3">{r.visits}</td><td className="pr-3">{r.unique_clients}</td><td className="pr-3">{r.classes}</td>
                        <td className="pr-3">{r.booked ? `${Math.round((100 * r.attended) / r.booked)} %` : "–"}</td><td>{r.no_show}</td></tr>
                    ))}
                  </tbody>
                </table>
              </CardBody>
            </Card>
          )}
        </>
      )}
      <p className="flex items-center gap-2 text-xs text-fg-3"><CalendarClock className="size-4" aria-hidden />{t("studio.privacyNote")}</p>
    </div>
  );
}
