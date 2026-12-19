import Link from "next/link";
import { ArrowLeft, ChevronRight, CookingPot } from "lucide-react";
import { getT } from "@/i18n/server";
import { requireNutritionClient } from "@/server/nutri-gate";
import { loadImportedRecipes } from "@/server/s-nutrition";
import { pageMetadata } from "@/lib/page-meta";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { RecipeImportForm } from "./import-form";

export const generateMetadata = () => pageMetadata("recipeLink");

export default async function RecipeLinkPage() {
  const { clientId } = await requireNutritionClient();
  const { t } = await getT();
  const recipes = await loadImportedRecipes(clientId);
  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-20 lg:pb-0">
      <Link href="/kunde/ernaehrung/werkzeuge" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-3 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("nutriTools.hub.title")}</Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("sNutrition.recipes.title")}</h1>
        <p className="mt-1 text-sm text-fg-2">{t("sNutrition.recipes.lead")}</p>
      </div>
      <RecipeImportForm />
      <Card data-testid="recipe-list">
        <CardHeader title={t("sNutrition.recipes.mine")} />
        <CardBody>
          {!recipes.length ? <p className="text-sm text-fg-2">{t("sNutrition.recipes.empty")}</p> : (
            <ul className="divide-y divide-line">
              {recipes.map((r) => (
                <li key={r.id}>
                  <Link href={`/kunde/ernaehrung/rezepte/${r.id}`} className="flex min-h-11 items-center gap-3 py-2 hover:text-gold">
                    <CookingPot className="size-4 shrink-0 text-gold" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{r.name}</span>
                      <span className="block text-xs text-fg-3">{r.kcal !== null ? t("sNutrition.recipes.perServing", { kcal: Math.round(r.kcal), p: Math.round(r.protein_g ?? 0) }) : t("sNutrition.recipes.noValues")}</span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-fg-3" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
