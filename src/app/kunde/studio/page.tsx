import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { loadOrgTz } from "@/server/calendar";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { ActionForm } from "@/components/ui/action-form";
import { CheckinCode } from "./checkin-code";
import { bookClassAction, cancelBookingAction } from "./actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("studio");

export default async function ClientStudioPage() {
  const { clientId, membership } = await requireClient();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const now = new Date();
  const until = new Date(now.getTime() + 14 * 86_400_000);
  const [{ data: classes }, { data: mine }, { data: visits }, tz, { count: locationCount }] = await Promise.all([
    supabase.from("studio_classes").select("id, title, starts_at, ends_at, capacity, cancel_hours, locations(name, is_active)").is("cancelled_at", null)
      .gte("starts_at", now.toISOString()).lte("starts_at", until.toISOString()).order("starts_at").limit(100),
    supabase.from("class_bookings").select("class_id, status").eq("client_id", clientId),
    supabase.from("studio_visits").select("id, checked_in_at, locations(name), studio_classes(title)").eq("client_id", clientId).order("checked_in_at", { ascending: false }).limit(20),
    loadOrgTz(membership.organizationId),
    supabase.from("locations").select("id", { count: "exact", head: true }).eq("is_active", true),
  ]);
  const ids = (classes ?? []).map((c) => c.id);
  const { data: counts } = ids.length ? await supabase.rpc("class_spots", { p_classes: ids }) : { data: [] };
  const free = new Map(((counts ?? []) as { class_id: string; taken: number }[]).map((r) => [r.class_id, r.taken]));
  const status = new Map((mine ?? []).map((b) => [b.class_id, b.status]));
  const list = (classes ?? []).filter((c) => (c.locations as unknown as { is_active: boolean } | null)?.is_active);
  return (
    <>
      <PageHeader title={t("studio.clientTitle")} description={t("studio.clientSubtitle")} />
      {!locationCount ? <EmptyState title={t("studio.clientNoStudio")} /> : (
        <div className="space-y-6">
          <Card>
            <CardHeader title={t("studio.checkinTitle")} description={t("studio.checkinHint")} />
            <CardBody><CheckinCode /></CardBody>
          </Card>
          <Card>
            <CardHeader title={t("studio.schedule")} description={t("studio.clientScheduleHint")} />
            <CardBody>
              {!list.length ? <p className="text-sm text-fg-3">{t("studio.noClasses")}</p> : (
                <ul className="divide-y divide-line" data-testid="client-schedule">
                  {list.map((c) => {
                    const s = status.get(c.id);
                    const taken = free.get(c.id) ?? 0;
                    const mineActive = s === "booked" || s === "waitlist";
                    return (
                      <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                        <div>
                          <p className="font-medium">{c.title}</p>
                          <p className="text-sm text-fg-3">{formatDateTime(c.starts_at, locale, tz)} · {(c.locations as unknown as { name: string }).name} · {t("studio.freeSpots", { n: Math.max(0, c.capacity - taken) })}</p>
                          {s && s !== "cancelled" && <Badge tone={s === "waitlist" ? "warning" : "success"} className="mt-1">{t(`studio.bookingStatus.${s}` as MessageKey)}</Badge>}
                        </div>
                        {mineActive
                          ? <ActionForm action={cancelBookingAction} submitLabel={t("studio.cancelBooking")} variant="secondary" hidden={{ class: c.id }} />
                          : <ActionForm action={bookClassAction} submitLabel={taken >= c.capacity ? t("studio.joinWaitlist") : t("studio.book")} hidden={{ class: c.id }} />}
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title={t("studio.history")} />
            <CardBody>
              {!visits?.length ? <p className="text-sm text-fg-3">{t("studio.noVisits")}</p> : (
                <ul className="space-y-1 text-sm">
                  {visits.map((v) => (
                    <li key={v.id}>{formatDateTime(v.checked_in_at, locale, tz)} · {(v.locations as unknown as { name: string } | null)?.name ?? "–"}{v.studio_classes ? ` · ${(v.studio_classes as unknown as { title: string }).title}` : ""}</li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>
      )}
    </>
  );
}
