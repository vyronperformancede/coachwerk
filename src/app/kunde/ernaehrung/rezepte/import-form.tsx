"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Clock, Link2, Minus } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { Checkbox, Field, Input } from "@/components/ui/form";
import { NumField, fromNum, toNum } from "@/components/s-nutrition/num-field";
import { previewRecipeLinkAction, saveImportedRecipeAction, type RecipePreview } from "@/server/s-nutrition-actions";

export function RecipeImportForm() {
  const { t } = useT();
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [preview, setPreview] = useState<RecipePreview | null>(null);
  const [vals, setVals] = useState({ kcal: "", protein_g: "", carbs_g: "", fat_g: "" });
  const [servings, setServings] = useState("1");
  const [rights, setRights] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, startLoad] = useTransition();
  const [saving, startSave] = useTransition();

  function load(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setPreview(null);
    startLoad(async () => {
      const r = await previewRecipeLinkAction(url);
      if (!r.ok) { setError(r.error); return; }
      setPreview(r.recipe);
      setServings(String(r.recipe.servings));
      const est = r.recipe.estimate;
      setVals(est.matched ? { kcal: fromNum(est.kcal), protein_g: fromNum(est.protein_g), carbs_g: fromNum(est.carbs_g), fat_g: fromNum(est.fat_g) } : { kcal: "", protein_g: "", carbs_g: "", fat_g: "" });
      setRights(false);
    });
  }

  function save() {
    if (!preview) return;
    setError(null);
    startSave(async () => {
      const r = await saveImportedRecipeAction({
        url: preview.url, name: preview.name, servings: Math.round(toNum(servings) ?? preview.servings), minutes: preview.minutes,
        ingredients: preview.ingredients, steps: preview.steps, rights,
        kcal: toNum(vals.kcal), protein_g: toNum(vals.protein_g), carbs_g: toNum(vals.carbs_g), fat_g: toNum(vals.fat_g),
      });
      if (r.ok) router.push(`/kunde/ernaehrung/rezepte/${r.id}`);
      else setError(r.error);
    });
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardBody>
          <form onSubmit={load} className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1">
              <Field label={t("sNutrition.recipes.url")}>{(p) => (
                <Input {...p} type="url" inputMode="url" value={url} required maxLength={500} placeholder={t("sNutrition.recipes.urlPlaceholder")} data-testid="recipe-url" onChange={(e) => setUrl(e.target.value)} />
              )}</Field>
            </div>
            <Button type="submit" loading={loading} data-testid="recipe-load"><Link2 className="size-4" aria-hidden />{t("sNutrition.recipes.load")}</Button>
          </form>
          {loading && <p className="mt-2 text-sm text-fg-2" role="status">{t("sNutrition.recipes.loading")}</p>}
          {error && !preview && <Alert tone="danger" className="mt-3">{t(error as MessageKey)}</Alert>}
        </CardBody>
      </Card>
      {preview && (
        <Card data-testid="recipe-preview">
          <CardHeader title={preview.name} description={preview.minutes ? <span className="inline-flex items-center gap-1"><Clock className="size-3.5" aria-hidden />{t("sNutrition.recipes.minutes", { min: preview.minutes })}</span> : undefined} />
          <CardBody className="space-y-4">
            <div>
              <h3 className="text-sm font-semibold">{t("sNutrition.recipes.ingredients")}</h3>
              <ul className="mt-2 space-y-1 text-sm">
                {preview.lines.map((l, i) => (
                  <li key={i} className="flex items-start gap-2">
                    {l.match ? <Check className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden /> : <Minus className="mt-0.5 size-4 shrink-0 text-fg-3" aria-hidden />}
                    <span className="min-w-0 break-words">{l.text}<span className="block text-xs text-fg-3">{l.match ? t("sNutrition.recipes.matched", { name: l.match }) : t("sNutrition.recipes.unmatched")}</span></span>
                  </li>
                ))}
              </ul>
            </div>
            {preview.steps.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold">{t("sNutrition.recipes.steps")}</h3>
                <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-fg-2">{preview.steps.slice(0, 3).map((s, i) => <li key={i} className="break-words">{s}</li>)}{preview.steps.length > 3 && <li className="list-none text-fg-3">…</li>}</ol>
              </div>
            )}
            <div className="rounded-lg border border-line bg-surface-2 p-3">
              <h3 className="text-sm font-semibold">{t("sNutrition.recipes.estimate")}</h3>
              <p className="mt-1 text-xs text-fg-3">{t("sNutrition.recipes.estimateHint", { matched: preview.estimate.matched, total: preview.estimate.total })}</p>
              <div className="mt-3 grid grid-cols-2 items-end gap-3 sm:grid-cols-5">
                <NumField label={t("sNutrition.recipes.servings")} value={servings} onChange={setServings} testId="recipe-servings" />
                <NumField label={t("sNutrition.recipes.kcal")} value={vals.kcal} onChange={(v) => setVals((o) => ({ ...o, kcal: v }))} testId="recipe-kcal" />
                <NumField label={t("sNutrition.recipes.protein")} value={vals.protein_g} onChange={(v) => setVals((o) => ({ ...o, protein_g: v }))} />
                <NumField label={t("sNutrition.recipes.carbs")} value={vals.carbs_g} onChange={(v) => setVals((o) => ({ ...o, carbs_g: v }))} />
                <NumField label={t("sNutrition.recipes.fat")} value={vals.fat_g} onChange={(v) => setVals((o) => ({ ...o, fat_g: v }))} />
              </div>
            </div>
            <Checkbox label={t("sNutrition.recipes.rights")} checked={rights} onChange={(e) => setRights(e.target.checked)} data-testid="recipe-rights" />
            {error && <Alert tone="danger">{t(error as MessageKey)}</Alert>}
            <Button onClick={save} loading={saving} disabled={!rights} data-testid="recipe-save">{t("sNutrition.recipes.save")}</Button>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
