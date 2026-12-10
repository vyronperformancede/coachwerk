import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import { requirePermission } from "@/server/auth";
import { Card, CardBody } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { ImportForm } from "./import-form";

export const metadata: Metadata = { title: "Kunden importieren" };

export default async function ImportPage() {
  await requirePermission("clients.manage");
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t("clients.csv.title")} description={t("clients.csv.hint")} />
      <Card><CardBody><ImportForm /></CardBody></Card>
    </div>
  );
}
