import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { requireClient } from "@/server/auth";
import { FormCheck } from "@/components/training/form-check";
import { isMovementId } from "@/lib/formcheck/movements";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("formCheck");

export default async function FormCheckPage({ searchParams }: { searchParams: Promise<{ uebung?: string }> }) {
  await requireClient();
  const { t } = await getT();
  const { uebung } = await searchParams;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link href="/kunde/training" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-2 hover:text-gold">
        <ArrowLeft className="size-4" aria-hidden />{t("workout.title")}
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("formCheck.title")}</h1>
        <p className="text-sm text-fg-2">{t("formCheck.subtitle")}</p>
      </div>
      <FormCheck initialMovement={isMovementId(uebung) ? uebung : "squat"} />
    </div>
  );
}
