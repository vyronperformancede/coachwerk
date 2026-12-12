import Link from "next/link";
import { getT } from "@/i18n/server";
import { requirePermission } from "@/server/auth";
import { Card, CardBody } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { ImportForm } from "./import-form";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("importClients");

export default async function ImportPage() {
  await requirePermission("clients.manage");
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t("clients.csv.title")} description={t("clients.csv.hint")} />
      <p className="mb-4 text-sm text-fg-2">{t("import.assistantHint")} <Link href="/app/import" className="text-gold underline">{t("import.title")}</Link></p>
      <Card><CardBody><ImportForm /></CardBody></Card>
    </div>
  );
}
