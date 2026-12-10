import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import { requirePermission } from "@/server/auth";
import { loadAppointmentTypes, loadClientOptions, loadHosts, loadOrgTz } from "@/server/calendar";
import { Card, CardBody } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { AppointmentForm } from "@/components/calendar/calendar-forms";
import { utcToZonedInput } from "@/lib/calendar";
import { requestTime } from "@/lib/time";

export const metadata: Metadata = { title: "Neuer Termin" };

export default async function NewAppointmentPage({ searchParams }: PageProps<"/app/kalender/neu">) {
  const { user, membership, permissions } = await requirePermission("calendar.manage");
  const { t } = await getT();
  const sp = await searchParams;
  const [types, hosts, clients, tz] = await Promise.all([
    loadAppointmentTypes(), loadHosts(membership.organizationId), loadClientOptions(membership.organizationId), loadOrgTz(membership.organizationId),
  ]);
  // Standard: nächste volle Stunde
  const next = new Date(Math.ceil(requestTime() / 3600_000) * 3600_000);
  const clientId = typeof sp.kunde === "string" && clients.some((c) => c.id === sp.kunde) ? sp.kunde : undefined;
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t("calendar.newAppointment")} description={t("calendar.timezoneNote", { tz })} />
      <Card><CardBody>
        <AppointmentForm types={types} hosts={hosts} clients={clients} me={user.id} canChooseHost={permissions.has("organization.manage")}
          defaultStart={utcToZonedInput(next, tz)} defaultClientId={clientId} />
      </CardBody></Card>
    </div>
  );
}
