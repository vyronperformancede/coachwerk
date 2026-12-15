import { notFound } from "next/navigation";
import { requirePermission } from "@/server/auth";
import { isoDateInTz } from "@/lib/training-schedule";
import { requestTime } from "@/lib/time";
import { RunDetailView } from "@/components/running/views";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("run");

export default async function ClientRunPage({ params }: PageProps<"/app/kunden/[id]/laufen/[runId]">) {
  await requirePermission("progress.view");
  const { id, runId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(runId)) notFound();
  const today = isoDateInTz(new Date(requestTime()));
  return (
    <div className="mx-auto max-w-3xl">
      <RunDetailView clientId={id} runId={runId} basePath={`/app/kunden/${id}/laufen`} mode="coach" today={today} />
    </div>
  );
}
