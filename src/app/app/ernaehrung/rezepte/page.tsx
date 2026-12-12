import Link from "next/link";
import { ArrowLeft, Plus } from "lucide-react";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { loadRecipeRefs } from "@/server/nutrition";
import { Card } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("recipes");

export default async function RecipesPage() {
  const { membership, permissions } = await requireStaff();
  const { t } = await getT();
  const supabase = await createClient();
  const { data } = await supabase.from("recipes").select("id").eq("organization_id", membership.organizationId).is("archived_at", null).order("name").limit(300);
  const recipes = [...(await loadRecipeRefs((data ?? []).map((r) => r.id))).values()].sort((a, b) => a.name.localeCompare(b.name, "de"));
  return (
    <>
      <Link href="/app/ernaehrung" className="mb-2 inline-flex min-h-11 items-center gap-1 text-sm text-fg-3 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("nutrition.title")}</Link>
      <PageHeader title={t("nutrition.recipes")} actions={permissions.has("nutrition.manage") && <span className="flex flex-wrap gap-2">
        <ButtonLink href="/app/ernaehrung/rezepte/import" variant="secondary">{t("recipeImport.title")}</ButtonLink>
        <ButtonLink href="/app/ernaehrung/rezepte/neu"><Plus className="size-4" aria-hidden />{t("nutrition.newRecipe")}</ButtonLink></span>} />
      {!recipes.length ? <EmptyState title={t("nutrition.noRecipes")} /> : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {recipes.map((r) => (
            <li key={r.id}>
              <Link href={`/app/ernaehrung/rezepte/${r.id}`} className="block rounded-xl focus-visible:outline-2 focus-visible:outline-gold">
                <Card className="p-4 transition-colors hover:border-gold/50">
                  <h2 className="font-semibold">{r.name}</h2>
                  <p className="mt-1 text-sm text-fg-2">
                    {r.servings} {t("nutrition.servings")} · {r.perServing.kcal ?? "?"} kcal {t("nutrition.perServing")} · P {r.perServing.protein_g ?? "?"} g
                  </p>
                  <p className="mt-1 text-xs text-fg-3">{r.ingredients.length} {t("nutrition.ingredients")}</p>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
