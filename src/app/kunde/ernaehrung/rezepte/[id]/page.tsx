import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock, ExternalLink } from "lucide-react";
import { getT } from "@/i18n/server";
import { requireNutritionClient } from "@/server/nutri-gate";
import { loadImportedRecipe } from "@/server/s-nutrition";
import { isoDateInTz } from "@/server/training";
import { pageMetadata } from "@/lib/page-meta";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EditValues, LogRecipe } from "./recipe-tools";

export const generateMetadata = () => pageMetadata("recipeLink");

export default async function ImportedRecipePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { clientId } = await requireNutritionClient();
  const { t } = await getT();
  const r = await loadImportedRecipe(clientId, id);
  if (!r) notFound();
  let host = "";
  try { host = new URL(r.source_url).hostname.replace(/^www\./, ""); } catch { /* gespeicherte URL ist geprüft */ }
  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-20 lg:pb-0">
      <Link href="/kunde/ernaehrung/rezepte" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-3 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("sNutrition.recipes.back")}</Link>
      <div>
        <h1 className="break-words text-2xl font-semibold tracking-tight">{r.name}</h1>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-fg-2">
          {r.minutes && <span className="inline-flex items-center gap-1"><Clock className="size-3.5" aria-hidden />{t("sNutrition.recipes.minutes", { min: r.minutes })}</span>}
          <span>{r.kcal !== null ? t("sNutrition.recipes.perServing", { kcal: Math.round(r.kcal), p: Math.round(r.protein_g ?? 0) }) : t("sNutrition.recipes.noValues")}</span>
          <a href={r.source_url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-11 items-center gap-1 text-gold hover:underline">{t("sNutrition.recipes.source")} ({host})<ExternalLink className="size-3.5" aria-hidden /></a>
        </p>
      </div>
      <Card>
        <CardHeader title={t("sNutrition.recipes.log")} />
        <CardBody><LogRecipe id={r.id} date={isoDateInTz(new Date())} hasValues={r.kcal !== null} /></CardBody>
      </Card>
      <Card>
        <CardHeader title={t("sNutrition.recipes.ingredients")} description={`${t("sNutrition.recipes.servings")}: ${r.servings}`} />
        <CardBody><ul className="list-disc space-y-1 pl-5 text-sm">{r.ingredients.map((x, i) => <li key={i} className="break-words">{x}</li>)}</ul></CardBody>
      </Card>
      {r.steps.length > 0 && (
        <Card>
          <CardHeader title={t("sNutrition.recipes.steps")} />
          <CardBody><ol className="list-decimal space-y-2 pl-5 text-sm">{r.steps.map((x, i) => <li key={i} className="break-words">{x}</li>)}</ol></CardBody>
        </Card>
      )}
      <Card>
        <CardHeader title={t("sNutrition.recipes.edit")} />
        <CardBody><EditValues id={r.id} initial={{ kcal: r.kcal, protein_g: r.protein_g, carbs_g: r.carbs_g, fat_g: r.fat_g, servings: r.servings }} /></CardBody>
      </Card>
    </div>
  );
}
