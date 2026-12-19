import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getLocale, getT } from "@/i18n/server";
import { requireNutritionClient } from "@/server/nutri-gate";
import { loadFoodPrices } from "@/server/s-nutrition";
import { isoDateInTz } from "@/server/training";
import { pageMetadata } from "@/lib/page-meta";
import { PriceList } from "./price-list";

export const generateMetadata = () => pageMetadata("proteinPrice");

export default async function ProteinPricePage() {
  const { clientId } = await requireNutritionClient();
  const [{ t }, locale] = await Promise.all([getT(), getLocale()]);
  const { prices, suggestions } = await loadFoodPrices(clientId, isoDateInTz(new Date()));
  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-20 lg:pb-0">
      <Link href="/kunde/ernaehrung/werkzeuge" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-3 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("nutriTools.hub.title")}</Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("sNutrition.price.title")}</h1>
        <p className="mt-1 text-sm text-fg-2">{t("sNutrition.price.lead")}</p>
      </div>
      <PriceList prices={prices} suggestions={suggestions} locale={locale === "de" ? "de-DE" : locale === "tr" ? "tr-TR" : "en-GB"} />
    </div>
  );
}
