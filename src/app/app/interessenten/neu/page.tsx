import { getT } from "@/i18n/server";
import { requirePermission } from "@/server/auth";
import { loadHosts } from "@/server/calendar";
import { Card, CardBody } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { LeadForm } from "@/components/leads/lead-forms";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("newLead");

export default async function NewLeadPage() {
  const { user, membership } = await requirePermission("leads.manage");
  const { t } = await getT();
  const team = await loadHosts(membership.organizationId);
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t("leads.newLead")} />
      <Card><CardBody><LeadForm team={team} me={user.id} /></CardBody></Card>
    </div>
  );
}
