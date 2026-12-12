import { getT } from "@/i18n/server";
import { requirePermission } from "@/server/auth";
import { Card, CardBody } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { ClientForm } from "@/components/clients/client-form";
import { createClientAction } from "../actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("newClient");

export default async function NewClientPage() {
  await requirePermission("clients.manage");
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t("clients.new")} />
      <Card><CardBody><ClientForm action={createClientAction} submitLabel={t("common.create")} /></CardBody></Card>
    </div>
  );
}
