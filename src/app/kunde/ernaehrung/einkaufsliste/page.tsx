import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { loadNutritionStructure } from "@/server/nutrition";
import { isoDateInTz } from "@/server/training";
import { EmptyState } from "@/components/ui/feedback";
import { ShoppingList } from "@/app/app/ernaehrung/[planId]/shopping-list";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("shoppingList");

export default async function ClientShoppingListPage() {
  const { clientId } = await requireClient();
  const { t } = await getT();
  const supabase = await createClient();
  const today = isoDateInTz(new Date());
  const { data: a } = await supabase.from("nutrition_assignments").select("plan_id").eq("client_id", clientId).in("status", ["active", "scheduled"])
    .lte("start_date", today).order("start_date", { ascending: false }).limit(1).maybeSingle();
  const { data: versionId } = a ? await supabase.rpc("nutrition_version_on", { p_plan: a.plan_id, p_date: today }) : { data: null };
  const days = versionId ? await loadNutritionStructure(versionId) : [];
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href="/kunde/ernaehrung" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-3 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("diary.title")}</Link>
      <h1 className="text-2xl font-semibold tracking-tight">{t("diary.shoppingList")}</h1>
      {days.length ? <ShoppingList days={days} title={t("nutrition.editor.shoppingList")} /> : <EmptyState title={t("diary.noPlan")} />}
    </div>
  );
}
