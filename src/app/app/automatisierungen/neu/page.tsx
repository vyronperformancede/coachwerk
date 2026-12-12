import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { requirePermission } from "@/server/auth";
import { loadOrgFeatures } from "@/server/billing";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { AutomationForm } from "@/components/automations/automation-forms";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("newAutomation");

export default async function NewAutomationPage() {
  const { membership } = await requirePermission("automations.manage");
  if (!(await loadOrgFeatures(membership.organizationId)).has("custom_automations")) redirect("/app/einstellungen/abo?funktion=custom_automations");
  const { t } = await getT();
  const { data: groups } = await (await createClient()).from("client_groups").select("id, name").eq("organization_id", membership.organizationId).order("name");
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title={t("automations.newAutomation")} />
      <Card><CardBody><AutomationForm groups={groups ?? []} initial={{ name: "", enabled: true, config: {}, actions: [{ type: "notify_coach" }] }} /></CardBody></Card>
    </div>
  );
}
