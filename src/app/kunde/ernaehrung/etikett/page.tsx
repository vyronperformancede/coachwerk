import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getLocale, getT } from "@/i18n/server";
import { requireNutritionClient } from "@/server/nutri-gate";
import { pageMetadata } from "@/lib/page-meta";
import { LabelScan } from "./label-scan";

export const generateMetadata = () => pageMetadata("labelScan");

export default async function LabelScanPage({ searchParams }: { searchParams: Promise<{ manuell?: string }> }) {
  const { manuell } = await searchParams;
  await requireNutritionClient();
  const [{ t }, locale] = await Promise.all([getT(), getLocale()]);
  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-20 lg:pb-0">
      <Link href="/kunde/ernaehrung/werkzeuge" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-3 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("nutriTools.hub.title")}</Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("sNutrition.label.title")}</h1>
        <p className="mt-1 text-sm text-fg-2">{t("sNutrition.label.lead")}</p>
      </div>
      <LabelScan locale={locale} manual={manuell === "1"} />
    </div>
  );
}
