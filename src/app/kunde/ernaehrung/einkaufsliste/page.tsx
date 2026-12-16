import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ShoppingCart } from "lucide-react";
import { getT } from "@/i18n/server";
import { requireClient } from "@/server/auth";
import { loadOrgFeatures } from "@/server/billing";
import { isoDateInTz } from "@/server/training";
import { EmptyState } from "@/components/ui/feedback";
import { ShoppingListView } from "@/components/nutrition/shopping-list-view";
import { loadShoppingSource, loadShoppingState } from "@/server/shopping";
import { pageMetadata } from "@/lib/page-meta";
import { saveShoppingStateAction } from "./actions";

export const generateMetadata = () => pageMetadata("shoppingList");

export default async function ClientShoppingListPage() {
  const { clientId, membership } = await requireClient();
  if (membership.kind === "personal" && !(await loadOrgFeatures(membership.organizationId)).has("nutrition")) redirect("/kunde/abo?funktion=nutrition");
  const { t } = await getT();
  const today = isoDateInTz(new Date());
  const [source, state] = await Promise.all([loadShoppingSource(clientId, today), loadShoppingState(clientId)]);
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href="/kunde/ernaehrung" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-3 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("diary.title")}</Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("shopping.title")}</h1>
        {source.kind === "plan" && <p className="mt-1 text-sm text-fg-2">{t("shopping.intro")}</p>}
      </div>
      {source.kind === "none"
        ? <EmptyState icon={<ShoppingCart className="size-6" aria-hidden />} title={t("shopping.emptyTitle")} text={t("shopping.emptyText")} />
        : <ShoppingListView days={source.days} source={source.kind} diaryRange={source.kind === "diary" ? { from: source.from, to: source.to } : undefined}
            initial={state} today={today} storageKey={clientId} save={saveShoppingStateAction} />}
    </div>
  );
}
