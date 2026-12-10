import type { Metadata } from "next";
import { requireClient } from "@/server/auth";
import { ProgressReport } from "@/components/progress/progress-report";

export const metadata: Metadata = { title: "Fortschrittsbericht" };

export default async function MyProgressReportPage({ searchParams }: PageProps<"/kunde/fortschritt/bericht">) {
  const { clientId, membership, firstName } = await requireClient();
  const sp = await searchParams;
  return <ProgressReport clientId={clientId} orgId={membership.organizationId} name={firstName} range={sp.range as string | undefined} />;
}
