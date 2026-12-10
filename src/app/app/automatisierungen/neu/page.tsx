import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { requirePermission } from "@/server/auth";
import { loadOrgFeatures } from "@/server/billing";
import { Card, CardBody } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { AutomationForm } from "@/components/automations/automation-forms";

export const metadata: Metadata = { title: "Neue Automatisierung" };

export default async function NewAutomationPage() {
  const { membership } = await requirePermission("automations.manage");
  if (!(await loadOrgFeatures(membership.organizationId)).has("custom_automations")) redirect("/app/einstellungen/abo?funktion=custom_automations");
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title={t("automations.newAutomation")} />
      <Card><CardBody><AutomationForm initial={{ name: "", enabled: true, config: {}, actions: [{ type: "notify_coach" }] }} /></CardBody></Card>
    </div>
  );
}
