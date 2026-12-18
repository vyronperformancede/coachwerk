import Link from "next/link";
import { FileSignature } from "lucide-react";
import { getT } from "@/i18n/server";
import { loadContract } from "@/server/goal-contract";

/** N13: Kurzhinweis in der Kundenakte mit Link zum Zielvertrag. */
export async function ContractFileLink({ clientId, today }: { clientId: string; today: string }) {
  const { t } = await getT();
  const c = await loadContract(clientId, today);
  const active = c?.status === "active" ? c : null;
  return (
    <Link href={`/app/kunden/${clientId}/zielvertrag`} data-testid="contract-file-link"
      className="flex min-h-12 items-center gap-3 rounded-[var(--radius-card)] border border-line bg-surface px-5 py-3 text-sm hover:border-gold">
      <FileSignature className="size-4 shrink-0 text-gold" aria-hidden />
      <span className="min-w-0 flex-1">
        {active ? t("smart.contract.fileCard", { progress: t("smart.contract.progress", { reached: active.reached, total: active.total }) }) : t("smart.contract.new")}
        {active && !active.client_signed_at && <span className="block text-xs text-warning">{t("smart.contract.awaiting")}</span>}
      </span>
    </Link>
  );
}
