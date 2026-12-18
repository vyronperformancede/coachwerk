import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { loadContract } from "@/server/goal-contract";
import { loadOrgTz } from "@/server/calendar";
import { isoDateInTz } from "@/lib/training-schedule";
import { CONTRACT_METRICS, type ContractMetric } from "@/lib/goal-contract";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { ContractCard } from "@/components/goal-contract/contract-card";
import { ContractStatusButtons, NewContractForm } from "@/components/goal-contract/contract-forms";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("goalContract");

/** N13: Zielvertrag eines Kunden (Coach). */
export default async function CoachGoalContractPage({ params }: PageProps<"/app/kunden/[id]/zielvertrag">) {
  const { membership } = await requirePermission("progress.view");
  const { id } = await params;
  const { t } = await getT();
  const supabase = await createClient();
  const { data: client } = await supabase.from("clients").select("id, first_name, last_name").eq("id", id).maybeSingle();
  if (!client) notFound();
  const today = isoDateInTz(new Date(), await loadOrgTz(membership.organizationId));
  const [contract, { data: meas }] = await Promise.all([
    loadContract(id, today),
    supabase.from("body_measurements").select("metric_key, value, measured_on").eq("client_id", id).in("metric_key", [...CONTRACT_METRICS]).order("measured_on", { ascending: false }).limit(200),
  ]);
  const latest: Partial<Record<ContractMetric, number>> = {};
  for (const m of meas ?? []) if (latest[m.metric_key as ContractMetric] == null) latest[m.metric_key as ContractMetric] = Number(m.value);
  const name = [client.first_name, client.last_name].filter(Boolean).join(" ");
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link href={`/app/kunden/${id}`} className="inline-block text-sm text-fg-2 hover:text-fg">← {name}</Link>
      <PageHeader title={t("smart.contract.title")} description={t("smart.contract.coachLead")} />
      {contract && (
        <ContractCard c={contract}>
          {contract.status === "active" && <ContractStatusButtons id={contract.id} clientId={id} />}
        </ContractCard>
      )}
      {contract?.status !== "active" && (
        <Card>
          <CardHeader title={t("smart.contract.new")} description={contract ? undefined : t("smart.contract.coachNone")} />
          <CardBody><NewContractForm clientId={id} today={today} latest={latest} /></CardBody>
        </Card>
      )}
    </div>
  );
}
