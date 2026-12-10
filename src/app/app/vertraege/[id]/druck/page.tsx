import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { requirePermission } from "@/server/auth";
import { loadContract } from "@/server/contracts";
import { ContractPrint } from "@/components/contracts/contract-print";

export const metadata: Metadata = { title: "Vertrag drucken" };

export default async function PrintContractPage({ params }: PageProps<"/app/vertraege/[id]/druck">) {
  const { id } = await params;
  await requirePermission("contracts.manage");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const c = await loadContract(id);
  if (!c?.body) notFound();
  const { t, locale } = await getT();
  return <ContractPrint c={c} t={t} locale={locale} />;
}
