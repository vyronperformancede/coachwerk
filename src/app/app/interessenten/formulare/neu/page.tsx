import { getT } from "@/i18n/server";
import { requirePermission } from "@/server/auth";
import { Card, CardBody } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { LeadFormEditor } from "@/components/leads/lead-forms";
import { loadBookingOptions } from "../booking-options";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("newForm");

export default async function NewLeadFormPage() {
  const { membership } = await requirePermission("leads.manage");
  const { t } = await getT();
  const options = await loadBookingOptions(membership.organizationId);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t("leads.forms.new")} description={t("leads.forms.text")} />
      <Card><CardBody><LeadFormEditor bookingOptions={options} /></CardBody></Card>
    </div>
  );
}
