import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { saveOwnGoalsAction } from "@/server/nutrition-goals-actions";
import { GoalsEditor } from "@/components/nutrition/goals-editor";
import { SettingsForm } from "./settings-form";
import { WeekBankSettings } from "./week-bank-settings";
import type { BankMinUnit, BankMode } from "@/lib/nutrition/smart";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("nutritionSettings");

export default async function NutritionSettingsPage() {
  const { clientId, membership } = await requireClient();
  const { t } = await getT();
  const supabase = await createClient();
  const today = new Date().toISOString().slice(0, 10);
  const [{ data }, { data: plan }] = await Promise.all([
    supabase.from("client_nutrition_settings").select("hide_calories, hide_body_weight, preferences, allergies, kcal_goal, protein_goal_g, carbs_goal_g, fat_goal_g, rest_kcal_goal, rest_protein_goal_g, rest_carbs_goal_g, rest_fat_goal_g, training_weekdays, adaptive_enabled, weekly_rate_kg, goals_set_by_staff, week_start, bank_mode, bank_boost, bank_protein_fixed, bank_min_unit, bank_min_value, bank_min_by_staff").eq("client_id", clientId).maybeSingle(),
    supabase.from("nutrition_assignments").select("plan_id").eq("client_id", clientId).eq("status", "active").lte("start_date", today)
      .or(`end_date.is.null,end_date.gte.${today}`).limit(1).maybeSingle(),
  ]);
  const personal = membership.kind === "personal";
  // Coach-Kunden: adaptives Ziel steuert der Coach; nur anzeigen, wenn eingerichtet
  const adaptive = personal ? "edit" : data?.adaptive_enabled ? "readOnly" : "hidden";
  const note = plan ? t("diary2.goalsFromPlan") : data?.goals_set_by_staff ? t("nutriGoals.goals.setByCoach") : t("diary2.goalsHint");
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href="/kunde/ernaehrung" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-3 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("diary.title")}</Link>
      <h1 className="text-2xl font-semibold tracking-tight">{t("diary.settings")}</h1>
      <h2 className="font-semibold">{t("diary2.goalsTitle")}</h2>
      <GoalsEditor
        action={saveOwnGoalsAction}
        adaptive={adaptive}
        adaptiveHint={personal ? t("nutriGoals.adaptive.hint") : t("nutriGoals.adaptive.managedByCoach")}
        note={note}
        values={{
          kcal_goal: data?.kcal_goal ?? null, protein_goal_g: data?.protein_goal_g ?? null, carbs_goal_g: data?.carbs_goal_g ?? null, fat_goal_g: data?.fat_goal_g ?? null,
          rest_kcal_goal: data?.rest_kcal_goal ?? null, rest_protein_goal_g: data?.rest_protein_goal_g ?? null, rest_carbs_goal_g: data?.rest_carbs_goal_g ?? null, rest_fat_goal_g: data?.rest_fat_goal_g ?? null,
          training_weekdays: data?.training_weekdays ?? [], adaptive_enabled: data?.adaptive_enabled ?? false, weekly_rate_kg: Number(data?.weekly_rate_kg ?? 0),
        }}
      />
      {!data?.hide_calories && (
        <WeekBankSettings
          kcalGoal={data?.kcal_goal ?? null}
          trainingDays={data?.training_weekdays ?? []}
          values={{ weekStart: data?.week_start ?? 0, mode: (data?.bank_mode ?? "even") as BankMode, boost: data?.bank_boost?.length === 7 ? (data.bank_boost as (number | null)[]) : [null, null, null, null, null, null, null], proteinFixed: data?.bank_protein_fixed ?? true,
            min: { unit: (data?.bank_min_unit ?? "pct") as BankMinUnit, value: data?.bank_min_value ?? null }, minLocked: data?.bank_min_by_staff ?? false }}
        />
      )}
      <SettingsForm values={{ hide_calories: data?.hide_calories ?? false, hide_body_weight: data?.hide_body_weight ?? false, preferences: data?.preferences ?? "", allergies: data?.allergies ?? "" }} />
    </div>
  );
}
