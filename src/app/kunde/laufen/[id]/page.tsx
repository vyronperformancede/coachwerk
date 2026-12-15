import { notFound } from "next/navigation";
import { requireClient } from "@/server/auth";
import { isoDateInTz } from "@/lib/training-schedule";
import { requestTime } from "@/lib/time";
import { RunDetailView } from "@/components/running/views";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("run");

export default async function RunPage({ params }: PageProps<"/kunde/laufen/[id]">) {
  const { clientId } = await requireClient();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const today = isoDateInTz(new Date(requestTime()));
  return (
    <div className="mx-auto max-w-3xl">
      <RunDetailView clientId={clientId} runId={id} basePath="/kunde/laufen" mode="client" today={today} />
    </div>
  );
}
