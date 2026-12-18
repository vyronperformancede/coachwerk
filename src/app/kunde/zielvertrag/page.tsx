import { FileSignature } from "lucide-react";
import { getT } from "@/i18n/server";
import { requireClient } from "@/server/auth";
import { loadContract } from "@/server/goal-contract";
import { isoDateInTz } from "@/lib/training-schedule";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { ContractCard } from "@/components/goal-contract/contract-card";
import { SignContractForm } from "@/components/goal-contract/contract-forms";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("goalContract");

/** N13: Zielvertrag mit dem Coach ansehen und bestätigen. */
export default async function ClientGoalContractPage() {
  const { clientId, firstName, lastName } = await requireClient();
  const { t } = await getT();
  const contract = await loadContract(clientId, isoDateInTz(new Date()));
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader title={t("smart.contract.title")} description={t("smart.contract.lead")} />
      {contract ? (
        <ContractCard c={contract}>
          {contract.status === "active" && !contract.client_signed_at && (
            <SignContractForm id={contract.id} defaultName={[firstName, lastName].filter(Boolean).join(" ")} />
          )}
        </ContractCard>
      ) : <EmptyState icon={<FileSignature className="size-6" aria-hidden />} title={t("smart.contract.none")} />}
    </div>
  );
}
