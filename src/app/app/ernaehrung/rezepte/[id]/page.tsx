import { notFound } from "next/navigation";
import { z } from "zod";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { toFoodRef } from "@/server/nutrition";
import { Button } from "@/components/ui/button";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { RecipeEditor } from "../recipe-editor";
import { archiveRecipeAction, resolvePendingIngredientAction } from "../../actions";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/form";
import { MicroTable } from "@/components/nutrition/micro-table";
import { cleanMicros, scaleAmount } from "@/lib/nutrition/micros";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("recipe");

export default async function RecipePage({ params, searchParams }: PageProps<"/app/ernaehrung/rezepte/[id]">) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  await requirePermission("nutrition.manage");
  const { t } = await getT();
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: r } = await supabase
    .from("recipes")
    .select("*, recipe_ingredients(id, amount, note, sort_order, foods(id, name, brand, unit, kcal, protein_g, carbs_g, fat_g, fiber_g, serving_size, serving_label, source, micros))")
    .eq("id", id)
    .maybeSingle();
  if (!r) notFound();
  const ings = [...(r.recipe_ingredients ?? [])].sort((a, b) => a.sort_order - b.sort_order).filter((i) => i.foods);
  const base = Number(r.servings);
  const target = z.coerce.number().min(0.5).max(100).catch(base).parse(sp.portionen ?? base);
  return (
    <>
      {sp.saved && <Alert tone="success" className="mb-4">{t("nutrition.recipeSaved")}</Alert>}
      {sp.importiert && <Alert tone="success" className="mb-4">{t("recipeImport.imported")}</Alert>}
      <PageHeader title={r.name} actions={<form action={archiveRecipeAction}><input type="hidden" name="id" value={r.id} /><Button type="submit" variant="ghost">{t("common.archive")}</Button></form>} />
      <RecipeEditor initial={{
        id: r.id, name: r.name, description: r.description ?? "", instructions: r.instructions ?? "", servings: Number(r.servings), prep_minutes: r.prep_minutes,
        ingredients: [...(r.recipe_ingredients ?? [])].sort((a, b) => a.sort_order - b.sort_order).filter((i) => i.foods)
          .map((i) => ({ key: i.id, food: toFoodRef(i.foods!), amount: Number(i.amount), note: i.note ?? "" })),
      }} />
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {r.pending_ingredients.length > 0 && (
          <Card className="min-w-0" data-testid="pending-ingredients">
            <CardHeader title={t("recipeImport.pending")} description={t("recipeImport.pendingHint")} />
            <CardBody>
              <ul className="divide-y divide-line text-sm">
                {r.pending_ingredients.map((line, i) => (
                  <li key={i} className="flex items-center justify-between gap-2 py-2">
                    <span>{line}</span>
                    <form action={resolvePendingIngredientAction}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="index" value={i} />
                      <Button type="submit" variant="ghost" size="sm">{t("recipeImport.markDone")}</Button></form>
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>
        )}
        <Card className="min-w-0">
          <CardHeader title={t("nutritionExt.scaleTitle")} description={t("nutritionExt.scaleHint", { servings: base })} />
          <CardBody className="space-y-3">
            <form className="flex flex-wrap items-end gap-2">
              <label className="text-sm text-fg-2">{t("nutritionExt.portions")}
                <Input type="number" name="portionen" min={0.5} max={100} step={0.5} defaultValue={target} className="mt-1 w-28" />
              </label>
              <Button type="submit" variant="secondary">{t("nutritionExt.scale")}</Button>
            </form>
            <table className="w-full text-sm" data-testid="scaled-ingredients">
              <tbody className="divide-y divide-line">
                {ings.map((i) => {
                  const amount = scaleAmount(Number(i.amount), base, target);
                  const serving = i.foods!.serving_size ? Number(i.foods!.serving_size) : null;
                  return (
                    <tr key={i.id}>
                      <td className="py-1.5 pr-2">{i.foods!.name}</td>
                      <td className="py-1.5 pr-2 text-right tabular-nums">{amount} {i.foods!.unit}</td>
                      <td className="py-1.5 text-right text-xs text-fg-3">{serving ? `≈ ${Math.round((amount / serving) * 10) / 10} × ${i.foods!.serving_label || `${serving} ${i.foods!.unit}`}` : ""}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <MicroTable title={t("nutritionExt.micros.perServing")} items={ings.map((i) => ({ micros: cleanMicros(i.foods!.micros), grams: Number(i.amount) / Math.max(base, 0.01) }))} />
          </CardBody>
        </Card>
      </div>
      {(r.source_url || r.source_note) && (
        <p className="mt-4 text-xs text-fg-3">{t("recipeImport.source")}: {r.source_note}{r.source_url && <> · <a href={r.source_url} target="_blank" rel="noopener noreferrer nofollow" className="underline">{r.source_url}</a></>}</p>
      )}
    </>
  );
}
