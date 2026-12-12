import { requireClient } from "@/server/auth";
import { ProgressReport } from "@/components/progress/progress-report";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("progressReport");

export default async function MyProgressReportPage({ searchParams }: PageProps<"/kunde/fortschritt/bericht">) {
  const { clientId, membership, firstName } = await requireClient();
  const sp = await searchParams;
  return <ProgressReport clientId={clientId} orgId={membership.organizationId} name={firstName} range={sp.range as string | undefined} />;
}
