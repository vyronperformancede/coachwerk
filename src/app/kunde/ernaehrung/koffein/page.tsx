import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { requireNutritionClient } from "@/server/nutri-gate";
import { loadCaffeineLogs } from "@/server/nutri-tools";
import { pageMetadata } from "@/lib/page-meta";
import { CaffeineClock } from "./caffeine-clock";

export const generateMetadata = () => pageMetadata("caffeine");

export default async function CaffeinePage() {
  const { clientId } = await requireNutritionClient();
  const { t } = await getT();
  const entries = await loadCaffeineLogs(clientId);
  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-20 lg:pb-0">
      <Link href="/kunde/ernaehrung/werkzeuge" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-3 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("nutriTools.hub.title")}</Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("nutriExtra.caffeine.title")}</h1>
        <p className="mt-1 text-sm text-fg-2">{t("nutriExtra.caffeine.lead")}</p>
      </div>
      <CaffeineClock entries={entries} />
    </div>
  );
}
