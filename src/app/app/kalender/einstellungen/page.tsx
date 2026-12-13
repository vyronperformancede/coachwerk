import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import { requirePermission } from "@/server/auth";
import { loadAppointmentTypes, loadAvailability, loadOrgTz } from "@/server/calendar";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { AppointmentTypeForm, ArchiveTypeButton, AvailabilityForm, ExceptionForm, RemoveExceptionButton } from "@/components/calendar/calendar-forms";
import { pageMetadata } from "@/lib/page-meta";
import { formatMoney } from "@/i18n/format";
import { onlinePaymentsReady, orgCurrency } from "@/server/paid-appointments";

export const generateMetadata = () => pageMetadata("calendarSettings");

export default async function CalendarSettingsPage() {
  const { user, membership } = await requirePermission("calendar.manage");
  const { t, locale } = await getT();
  const [types, availability, tz, paymentsReady, currency] = await Promise.all([
    loadAppointmentTypes(), loadAvailability(user.id), loadOrgTz(membership.organizationId), onlinePaymentsReady(membership.organizationId),
    orgCurrency(membership.organizationId),
  ]);
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t("calendar.settingsLink")} description={t("calendar.timezoneNote", { tz })} />
      <Card>
        <CardHeader title={t("calendar.types.title")} description={t("calendar.types.text")} />
        {types.length === 0 ? <EmptyState title={t("calendar.types.empty")} /> : (
          <ul className="divide-y divide-line border-b border-line">
            {types.map((x) => (
              <li key={x.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium">{x.name}
                    {x.client_bookable && <Badge tone="gold">{t("calendar.types.bookable")}</Badge>}
                    {x.price_cents != null && <Badge tone={paymentsReady ? "success" : "neutral"}>{formatMoney(x.price_cents, locale, x.currency)}</Badge>}</p>
                  <p className="text-xs text-fg-2">{t(`calendar.kinds.${x.kind}`)} · {t("calendar.types.minutes", { n: x.duration_min })} · {t(`calendar.locations.${x.location}`)}</p>
                </div>
                <ArchiveTypeButton id={x.id} />
              </li>
            ))}
          </ul>
        )}
        <CardBody><AppointmentTypeForm paymentsReady={paymentsReady} currency={currency} /></CardBody>
      </Card>
      <Card>
        <CardHeader title={t("calendar.availability.title")} description={t("calendar.availability.text", { tz })} />
        <CardBody><AvailabilityForm rules={availability.rules} /></CardBody>
      </Card>
      <Card>
        <CardHeader title={t("calendar.availability.exceptions")} description={t("calendar.availability.exceptionsText")} />
        {availability.exceptions.length === 0 ? <p className="px-4 pb-2 text-sm text-fg-2">{t("calendar.availability.noExceptions")}</p> : (
          <ul className="divide-y divide-line border-b border-line">
            {availability.exceptions.map((e) => (
              <li key={e.id} className="flex items-center gap-3 px-4 py-2 text-sm">
                <span className="flex-1">{formatDateTime(e.starts_at, locale, tz)} – {formatDateTime(e.ends_at, locale, tz)}{e.note ? ` · ${e.note}` : ""}</span>
                <RemoveExceptionButton id={e.id} />
              </li>
            ))}
          </ul>
        )}
        <CardBody><ExceptionForm /></CardBody>
      </Card>
    </div>
  );
}
