import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { loadAppointmentTypes, loadOrgTz } from "@/server/calendar";
import { Card, CardBody } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { BookingWidget } from "@/components/calendar/booking";
import { dayInTz } from "@/lib/calendar";
import { requestTime } from "@/lib/time";
import { pageMetadata } from "@/lib/page-meta";
import { onlinePaymentsReady } from "@/server/paid-appointments";

export const generateMetadata = () => pageMetadata("bookAppointment");

export default async function BookPage() {
  const { membership } = await requireClient();
  const { t } = await getT();
  const supabase = await createClient();
  const [types, tz, hosts, paymentsReady] = await Promise.all([
    loadAppointmentTypes(), loadOrgTz(membership.organizationId), supabase.rpc("bookable_hosts"), onlinePaymentsReady(membership.organizationId),
  ]);
  // Termintypen mit Preis nur, wenn direkt online bezahlt werden kann
  const bookable = types.filter((x) => x.client_bookable && x.organization_id === membership.organizationId && (x.price_cents == null || paymentsReady));
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t("calendar.book.title")} description={t("calendar.timezoneNote", { tz })} />
      <Card><CardBody>
        <BookingWidget types={bookable.map((x) => ({ id: x.id, name: x.name, duration_min: x.duration_min, description: x.description, cancel_notice_hours: x.cancel_notice_hours, price_cents: x.price_cents, currency: x.currency }))}
          hosts={hosts.data ?? []} tz={tz} today={dayInTz(new Date(requestTime()), tz)} />
      </CardBody></Card>
    </div>
  );
}
