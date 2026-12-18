import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { requireNutritionClient } from "@/server/nutri-gate";
import { isoDateInTz } from "@/server/training";
import { loadRemaining } from "@/server/nutri-tools";
import { pageMetadata } from "@/lib/page-meta";
import { createClient } from "@/lib/supabase/server";
import { toFoodRef } from "@/server/nutrition";
import type { FoodRef } from "@/lib/nutrition/plan";
import { ProductDuel } from "./duel";

export const generateMetadata = () => pageMetadata("productDuel");

const FOOD_COLS = "id, name, brand, unit, kcal, protein_g, carbs_g, fat_g, fiber_g, serving_size, serving_label, portions, source, source_ref";

/** Vorauswahl per Link (?a=…&b=…): Lebensmittel-ID oder Barcode aus den eigenen bzw. Organisations-Lebensmitteln. */
async function preselect(orgId: string, clientId: string, key: string | undefined): Promise<FoodRef | null> {
  if (!key) return null;
  const isId = /^[0-9a-f-]{36}$/i.test(key);
  if (!isId && !/^[0-9]{6,14}$/.test(key)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("foods").select(FOOD_COLS).eq("organization_id", orgId).is("archived_at", null)
    .or(`owner_client_id.is.null,owner_client_id.eq.${clientId}`).eq(isId ? "id" : "barcode", key).limit(1).maybeSingle();
  return data ? toFoodRef(data) : null;
}

export default async function ProductDuelPage({ searchParams }: { searchParams: Promise<{ a?: string; b?: string }> }) {
  const { clientId, membership } = await requireNutritionClient();
  const sp = await searchParams;
  const [initialA, initialB] = await Promise.all([preselect(membership.organizationId, clientId, sp.a), preselect(membership.organizationId, clientId, sp.b)]);
  const { t } = await getT();
  const today = isoDateInTz(new Date());
  const remaining = await loadRemaining(clientId, today);
  return (
    <div className="mx-auto max-w-3xl space-y-4 pb-20 lg:pb-0">
      <Link href="/kunde/ernaehrung/werkzeuge" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-3 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("nutriTools.hub.title")}</Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("nutriExtra.duel.title")}</h1>
        <p className="mt-1 text-sm text-fg-2">{t("nutriExtra.duel.lead")}</p>
      </div>
      <ProductDuel remaining={remaining} date={today} initialA={initialA} initialB={initialB} />
    </div>
  );
}
