import { notFound } from "next/navigation";
import { z } from "zod";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { loadNutritionStructure } from "@/server/nutrition";
import { PrintLogo } from "@/components/brand/logo";
import { PrintButton } from "@/app/app/training/[programId]/druck/print-button";
import { PlanView } from "../plan-view";
import { ShoppingList } from "../shopping-list";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("printNutritionPlan");

export default async function PrintNutritionPage({ params, searchParams }: PageProps<"/app/ernaehrung/[planId]/druck">) {
  const { planId } = await params;
  const v = z.string().uuid().safeParse((await searchParams).version);
  if (!z.string().uuid().safeParse(planId).success || !v.success) notFound();
  await requireStaff();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const [{ data: plan }, { data: version }] = await Promise.all([
    supabase.from("nutrition_plans").select("name, description, clients(first_name, last_name)").eq("id", planId).maybeSingle(),
    supabase.from("nutrition_plan_versions").select("version, effective_from").eq("id", v.data).eq("plan_id", planId).maybeSingle(),
  ]);
  if (!plan || !version) notFound();
  const days = await loadNutritionStructure(v.data);
  return (
    <article className="mx-auto max-w-3xl space-y-6 print:max-w-none">
      <div className="flex items-start justify-between gap-4 border-b border-line pb-4">
        <div>
          <PrintLogo />
          <h1 className="mt-4 text-2xl font-semibold">{plan.name}</h1>
          {plan.clients && <p className="text-fg-2">{plan.clients.first_name} {plan.clients.last_name}</p>}
          <p className="text-sm text-fg-3">{t("training.editor.version", { version: version.version })}{version.effective_from ? ` · ${t("training.editor.publishedOn", { date: formatDate(version.effective_from, locale) })}` : ""}</p>
        </div>
        <PrintButton />
      </div>
      {plan.description && <p className="text-fg-2">{plan.description}</p>}
      <PlanView days={days} />
      <ShoppingList days={days} />
      <p className="text-xs text-fg-3">{t("nutrition.disclaimer")} {t("nutrition.offAttribution")}</p>
    </article>
  );
}
