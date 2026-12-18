import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { loadOrgFeatures } from "@/server/billing";
import { isoDateInTz } from "@/server/training";
import { pageMetadata } from "@/lib/page-meta";
import { PantryView } from "./pantry";

export const generateMetadata = () => pageMetadata("pantry");

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);

export default async function PantryPage() {
  const { clientId, membership } = await requireClient();
  if (membership.kind === "personal" && !(await loadOrgFeatures(membership.organizationId)).has("nutrition")) redirect("/kunde/abo?funktion=nutrition");
  const { t } = await getT();
  const supabase = await createClient();
  const today = isoDateInTz(new Date());
  const { data } = await supabase.from("pantry_items").select("id, name, quantity, unit, best_before").eq("client_id", clientId)
    .order("best_before", { ascending: true, nullsFirst: false }).order("name").limit(200);
  const items = (data ?? []).map((r) => ({ ...r, quantity: r.quantity == null ? null : Number(r.quantity), daysLeft: r.best_before ? daysBetween(today, r.best_before) : null }));
  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-20 lg:pb-0">
      <Link href="/kunde/ernaehrung/werkzeuge" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-3 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("nutriTools.hub.title")}</Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("nutriTools.pantry.title")}</h1>
        <p className="mt-1 text-sm text-fg-2">{t("nutriTools.pantry.lead")}</p>
      </div>
      <PantryView items={items} />
    </div>
  );
}
