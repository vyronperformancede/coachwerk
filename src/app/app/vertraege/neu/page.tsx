import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { loadClientOptions, loadOrgTz } from "@/server/calendar";
import { loadOrgForContract, loadPackages, loadTemplates } from "@/server/contracts";
import { dayInTz } from "@/lib/calendar";
import { requestTime } from "@/lib/time";
import { Card, CardBody } from "@/components/ui/card";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { ContractForm } from "@/components/contracts/contract-forms";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("newContract");
const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/.test(v);

export default async function NewContractPage({ searchParams }: PageProps<"/app/vertraege/neu">) {
  const { membership } = await requirePermission("contracts.manage");
  const { t } = await getT();
  const sp = await searchParams;
  const [clients, packages, templates, tz, org] = await Promise.all([
    loadClientOptions(membership.organizationId), loadPackages(), loadTemplates(), loadOrgTz(membership.organizationId), loadOrgForContract(membership.organizationId),
  ]);
  const clientId = isUuid(sp.kunde) && clients.some((c) => c.id === sp.kunde) ? sp.kunde : undefined;
  // Aus Interessent umgewandelter Kunde: angebotenes Paket übernehmen
  let lead: { id: string; name: string; package_id: string | null } | undefined;
  if (clientId) {
    const { data } = await (await createClient()).from("leads").select("id, first_name, last_name, package_id").eq("converted_client_id", clientId).maybeSingle();
    if (data) lead = { id: data.id, name: `${data.first_name} ${data.last_name}`.trim(), package_id: data.package_id };
  }
  const active = packages.filter((p) => p.is_active);
  const packageId = isUuid(sp.paket) && active.some((p) => p.id === sp.paket) ? sp.paket : lead?.package_id ?? undefined;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t("contracts.newContract")} />
      <Alert tone="warning">{t("contracts.legalDraft")}</Alert>
      <Card><CardBody>
        <ContractForm clients={clients} packages={active} templates={templates} currency={org?.currency ?? "EUR"}
          defaults={{ clientId, packageId, leadId: lead?.id, leadName: lead?.name, start: dayInTz(new Date(requestTime()), tz) }} />
      </CardBody></Card>
    </div>
  );
}
