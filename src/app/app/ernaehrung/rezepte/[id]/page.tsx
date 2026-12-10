import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { toFoodRef } from "@/server/nutrition";
import { Button } from "@/components/ui/button";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { RecipeEditor } from "../recipe-editor";
import { archiveRecipeAction } from "../../actions";

export const metadata: Metadata = { title: "Rezept" };

export default async function RecipePage({ params, searchParams }: PageProps<"/app/ernaehrung/rezepte/[id]">) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  await requirePermission("nutrition.manage");
  const { t } = await getT();
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: r } = await supabase
    .from("recipes")
    .select("*, recipe_ingredients(id, amount, note, sort_order, foods(id, name, brand, unit, kcal, protein_g, carbs_g, fat_g, fiber_g, serving_size, source))")
    .eq("id", id)
    .maybeSingle();
  if (!r) notFound();
  return (
    <>
      {sp.saved && <Alert tone="success" className="mb-4">{t("nutrition.recipeSaved")}</Alert>}
      <PageHeader title={r.name} actions={<form action={archiveRecipeAction}><input type="hidden" name="id" value={r.id} /><Button type="submit" variant="ghost">{t("common.archive")}</Button></form>} />
      <RecipeEditor initial={{
        id: r.id, name: r.name, description: r.description ?? "", instructions: r.instructions ?? "", servings: Number(r.servings), prep_minutes: r.prep_minutes,
        ingredients: [...(r.recipe_ingredients ?? [])].sort((a, b) => a.sort_order - b.sort_order).filter((i) => i.foods)
          .map((i) => ({ key: i.id, food: toFoodRef(i.foods!), amount: Number(i.amount), note: i.note ?? "" })),
      }} />
    </>
  );
}
