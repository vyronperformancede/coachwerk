import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { SettingsForm } from "./settings-form";
import { GoalsForm } from "./goals-form";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("nutritionSettings");

export default async function NutritionSettingsPage() {
  const { clientId } = await requireClient();
  const { t } = await getT();
  const supabase = await createClient();
  const today = new Date().toISOString().slice(0, 10);
  const [{ data }, { data: plan }] = await Promise.all([
    supabase.from("client_nutrition_settings").select("hide_calories, hide_body_weight, preferences, allergies, kcal_goal, protein_goal_g, carbs_goal_g, fat_goal_g").eq("client_id", clientId).maybeSingle(),
    supabase.from("nutrition_assignments").select("plan_id").eq("client_id", clientId).eq("status", "active").lte("start_date", today)
      .or(`end_date.is.null,end_date.gte.${today}`).limit(1).maybeSingle(),
  ]);
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href="/kunde/ernaehrung" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-3 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("diary.title")}</Link>
      <h1 className="text-2xl font-semibold tracking-tight">{t("diary.settings")}</h1>
      <GoalsForm planActive={!!plan} values={{ kcal_goal: data?.kcal_goal ?? null, protein_goal_g: data?.protein_goal_g ?? null, carbs_goal_g: data?.carbs_goal_g ?? null, fat_goal_g: data?.fat_goal_g ?? null }} />
      <SettingsForm values={{ hide_calories: data?.hide_calories ?? false, hide_body_weight: data?.hide_body_weight ?? false, preferences: data?.preferences ?? "", allergies: data?.allergies ?? "" }} />
    </div>
  );
}
