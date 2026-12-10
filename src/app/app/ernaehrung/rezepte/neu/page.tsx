import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import { requirePermission } from "@/server/auth";
import { PageHeader } from "@/components/ui/feedback";
import { RecipeEditor } from "../recipe-editor";

export const metadata: Metadata = { title: "Rezept anlegen" };

export default async function NewRecipePage() {
  await requirePermission("nutrition.manage");
  const { t } = await getT();
  return (
    <>
      <PageHeader title={t("nutrition.newRecipe")} />
      <RecipeEditor initial={{ id: null, name: "", description: "", instructions: "", servings: 1, prep_minutes: null, ingredients: [] }} />
    </>
  );
}
