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

export const generateMetadata = () => pageMetadata("bookAppointment");

export default async function BookPage() {
  const { membership } = await requireClient();
  const { t } = await getT();
  const supabase = await createClient();
  const [types, tz, hosts] = await Promise.all([
    loadAppointmentTypes(), loadOrgTz(membership.organizationId), supabase.rpc("bookable_hosts"),
  ]);
  const bookable = types.filter((x) => x.client_bookable && x.organization_id === membership.organizationId);
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t("calendar.book.title")} description={t("calendar.timezoneNote", { tz })} />
      <Card><CardBody>
        <BookingWidget types={bookable.map((x) => ({ id: x.id, name: x.name, duration_min: x.duration_min, description: x.description, cancel_notice_hours: x.cancel_notice_hours }))}
          hosts={hosts.data ?? []} tz={tz} today={dayInTz(new Date(requestTime()), tz)} />
      </CardBody></Card>
    </div>
  );
}
