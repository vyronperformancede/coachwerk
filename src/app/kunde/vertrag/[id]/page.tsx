import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate, formatDateTime } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { loadContract } from "@/server/contracts";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { PrintButton } from "@/components/ui/print-button";
import { ContractStatusBadge } from "@/components/contracts/contract-status";
import { ClientContractActions } from "@/components/contracts/contract-forms";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("coachingContract");

export default async function ClientContractPage({ params }: PageProps<"/kunde/vertrag/[id]">) {
  const { id } = await params;
  const { clientId } = await requireClient();
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { t, locale } = await getT();
  const c = await loadContract(id);
  if (!c || c.client_id !== clientId || !c.body) notFound();
  const cancelDate = c.status === "active" ? ((await (await createClient()).rpc("contract_cancel_date", { p_contract: id })).data as string | null) : null;
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href="/kunde/vertrag" className="inline-flex items-center gap-1 text-sm text-fg-2 hover:text-fg print:hidden"><ArrowLeft className="size-4" aria-hidden />{t("contracts.clientTitle")}</Link>
      <PageHeader title={c.title} description={<ContractStatusBadge status={c.status} t={t} />} actions={<PrintButton label={t("contracts.detail.print")} />} />
      <ClientContractActions id={c.id} status={c.status} sha={c.body_sha256} cancelDate={cancelDate ? formatDate(cancelDate, locale) : null} />
      <Card>
        <CardBody><pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed">{c.body}</pre></CardBody>
      </Card>
      <Card>
        <CardHeader title={t("contracts.detail.history")} />
        <CardBody>
          <ol className="space-y-1 text-sm">
            {c.events.filter((e) => e.kind !== "created").map((e) => (
              <li key={e.id}><span className="text-fg-3">{formatDateTime(e.created_at, locale)}</span> · {t(`contracts.detail.events.${e.kind}` as MessageKey)}</li>
            ))}
          </ol>
          {c.body_sha256 && <p className="mt-3 break-all font-mono text-[10px] text-fg-3">{t("contracts.detail.hash")}: {c.body_sha256}</p>}
        </CardBody>
      </Card>
    </div>
  );
}
