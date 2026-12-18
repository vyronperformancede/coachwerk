import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { z } from "zod";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { loadOrgFeatures } from "@/server/billing";
import { loadRecipeRefs } from "@/server/nutrition";
import { cookingSteps } from "@/lib/nutrition/tools";
import { pageMetadata } from "@/lib/page-meta";
import { CookMode } from "./cook";

export const generateMetadata = () => pageMetadata("cookMode");

export default async function CookModePage({ params }: PageProps<"/kunde/ernaehrung/rezept/[id]">) {
  const { membership } = await requireClient();
  if (membership.kind === "personal" && !(await loadOrgFeatures(membership.organizationId)).has("nutrition")) redirect("/kunde/abo?funktion=nutrition");
  const id = z.string().uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const { t } = await getT();
  const supabase = await createClient();
  // RLS: nur Rezepte der eigenen Organisation sind lesbar
  const [{ data: recipe }, refs] = await Promise.all([
    supabase.from("recipes").select("id, name, servings, instructions").eq("id", id.data).maybeSingle(),
    loadRecipeRefs([id.data]),
  ]);
  const ref = refs.get(id.data);
  if (!recipe || !ref) notFound();
  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-20 lg:pb-0">
      <Link href="/kunde/ernaehrung" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-3 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("nutriTools.cook.back")}</Link>
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-gold">{t("nutriTools.cook.title")}</p>
        <h1 className="text-2xl font-semibold tracking-tight">{recipe.name}</h1>
      </div>
      <CookMode recipe={{
        name: recipe.name, servings: Number(recipe.servings) || 1, steps: cookingSteps(recipe.instructions),
        ingredients: ref.ingredients.map((i) => ({ name: i.food.name, amount: i.amount, unit: i.food.unit })),
        perServing: { kcal: ref.perServing.kcal, protein: ref.perServing.protein_g, carbs: ref.perServing.carbs_g, fat: ref.perServing.fat_g },
      }} />
    </div>
  );
}
