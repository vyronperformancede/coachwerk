import { getT } from "@/i18n/server";
import { requirePermission } from "@/server/auth";
import { createClient } from "@/lib/supabase/server";
import { loadAppointmentTypes, loadClientOptions, loadHosts, loadOrgTz } from "@/server/calendar";
import { Card, CardBody } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { AppointmentForm } from "@/components/calendar/calendar-forms";
import { utcToZonedInput } from "@/lib/calendar";
import { requestTime } from "@/lib/time";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("newAppointment");

export default async function NewAppointmentPage({ searchParams }: PageProps<"/app/kalender/neu">) {
  const { user, membership, permissions } = await requirePermission("calendar.manage");
  const { t } = await getT();
  const sp = await searchParams;
  const [types, hosts, clients, tz] = await Promise.all([
    loadAppointmentTypes(), loadHosts(membership.organizationId), loadClientOptions(membership.organizationId), loadOrgTz(membership.organizationId),
  ]);
  // Standard: nächste volle Stunde
  const next = new Date(Math.ceil(requestTime() / 3600_000) * 3600_000);
  let lead: { id: string; name: string } | undefined;
  if (typeof sp.interessent === "string" && /^[0-9a-f-]{36}$/.test(sp.interessent)) {
    const { data } = await (await createClient()).from("leads").select("id, first_name, last_name").eq("id", sp.interessent).maybeSingle();
    if (data) lead = { id: data.id, name: `${data.first_name} ${data.last_name}`.trim() };
  }
  const clientId = typeof sp.kunde === "string" && clients.some((c) => c.id === sp.kunde) ? sp.kunde : undefined;
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t("calendar.newAppointment")} description={t("calendar.timezoneNote", { tz })} />
      <Card><CardBody>
        <AppointmentForm types={types} hosts={hosts} clients={clients} me={user.id} canChooseHost={permissions.has("organization.manage")}
          defaultStart={utcToZonedInput(next, tz)} defaultClientId={clientId} lead={lead} />
      </CardBody></Card>
    </div>
  );
}
