import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { SettingsForm } from "./settings-form";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("nutritionSettings");

export default async function NutritionSettingsPage() {
  const { clientId } = await requireClient();
  const { t } = await getT();
  const supabase = await createClient();
  const { data } = await supabase.from("client_nutrition_settings").select("hide_calories, hide_body_weight, preferences, allergies").eq("client_id", clientId).maybeSingle();
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href="/kunde/ernaehrung" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-3 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("diary.title")}</Link>
      <h1 className="text-2xl font-semibold tracking-tight">{t("diary.settings")}</h1>
      <SettingsForm values={{ hide_calories: data?.hide_calories ?? false, hide_body_weight: data?.hide_body_weight ?? false, preferences: data?.preferences ?? "", allergies: data?.allergies ?? "" }} />
    </div>
  );
}
