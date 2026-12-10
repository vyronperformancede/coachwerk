import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import { requireClient } from "@/server/auth";
import { PageHeader } from "@/components/ui/feedback";
import { ProgressView } from "@/components/progress/progress-view";

export const metadata: Metadata = { title: "Fortschritt" };

export default async function MyProgressPage({ searchParams }: PageProps<"/kunde/fortschritt">) {
  const { clientId, membership } = await requireClient();
  const sp = await searchParams;
  const { t } = await getT();
  return (
    <>
      <PageHeader title={t("progress.title")} description={t("progress.subtitle")} />
      <ProgressView clientId={clientId} orgId={membership.organizationId} mode="client" basePath="/kunde/fortschritt" reportPath="/kunde/fortschritt/bericht"
        params={{ metric: sp.metric as string | undefined, range: sp.range as string | undefined, gran: sp.gran as string | undefined }} canEdit canDefine={false} />
    </>
  );
}
