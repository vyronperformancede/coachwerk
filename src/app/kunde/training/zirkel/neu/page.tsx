import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { requireClient } from "@/server/auth";
import { Card, CardBody } from "@/components/ui/card";
import { buttonClasses } from "@/components/ui/button";
import { pageMetadata } from "@/lib/page-meta";
import { OwnCircuitForm } from "../own-circuit-form";

export const generateMetadata = () => pageMetadata("training");

export default async function NewOwnCircuitPage() {
  await requireClient();
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href="/kunde/training" className={buttonClasses("ghost", "sm")}><ArrowLeft className="size-4" aria-hidden />{t("workout.title")}</Link>
      <h1 className="text-2xl font-semibold tracking-tight">{t("circuit.own.newTitle")}</h1>
      <p className="text-sm text-fg-2">{t("circuit.own.lead")}</p>
      <Card><CardBody><OwnCircuitForm /></CardBody></Card>
    </div>
  );
}
