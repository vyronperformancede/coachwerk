"use client";

import { useCallback, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { Input, Textarea } from "@/components/ui/form";
import { ItemPicker } from "@/components/nutrition/item-picker";
import { MacroSummary } from "@/components/nutrition/macro-summary";
import { recipeNutrients } from "@/lib/nutrition/calc";
import type { FoodRef } from "@/lib/nutrition/plan";
import { saveRecipeAction, searchItemsAction, resolveBaseFoodAction } from "../actions";

export interface RecipeValues {
  id: string | null; name: string; description: string; instructions: string; servings: number; prep_minutes: number | null;
  ingredients: { key: string; food: FoodRef; amount: number; note: string }[];
}

export function RecipeEditor({ initial }: { initial: RecipeValues }) {
  const { t } = useT();
  const router = useRouter();
  const [r, setR] = useState(initial);
  const [picker, setPicker] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const calc = useMemo(() => recipeNutrients(r.ingredients.map((i) => ({ amount: i.amount, food: i.food.per100 })), r.servings), [r]);
  const search = useCallback((q: string) => searchItemsAction(q, false), []);

  const save = () => start(async () => {
    setError(null);
    const res = await saveRecipeAction({
      id: r.id, name: r.name, description: r.description, instructions: r.instructions, servings: r.servings, prep_minutes: r.prep_minutes ?? "",
      ingredients: r.ingredients.map((i) => ({ food_id: i.food.id, amount: i.amount, note: i.note || null })),
    });
    if (!res.ok) { setError(res.error ?? "errors.generic"); return; }
    router.push(`/app/ernaehrung/rezepte/${res.id}?saved=1`);
    router.refresh();
  });

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <div className="space-y-4">
        {error && <Alert tone="danger">{t(error as MessageKey)}</Alert>}
        <Card className="space-y-3 p-4">
          <label className="block space-y-1 text-sm"><span>{t("nutrition.recipeName")}</span>
            <Input value={r.name} required maxLength={160} onChange={(e) => setR({ ...r, name: e.target.value })} /></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1 text-sm"><span>{t("nutrition.servings")}</span>
              <Input type="number" min={0.5} step={0.5} max={100} value={r.servings} onChange={(e) => setR({ ...r, servings: Math.max(0.5, Number(e.target.value) || 1) })} /></label>
            <label className="block space-y-1 text-sm"><span>{t("nutrition.prepMinutes")}</span>
              <Input type="number" min={0} max={1440} value={r.prep_minutes ?? ""} onChange={(e) => setR({ ...r, prep_minutes: e.target.value === "" ? null : Number(e.target.value) })} /></label>
          </div>
          <label className="block space-y-1 text-sm"><span>{t("training.description")}</span>
            <Textarea value={r.description} maxLength={4000} onChange={(e) => setR({ ...r, description: e.target.value })} /></label>
        </Card>
        <Card>
          <CardHeader title={t("nutrition.ingredients")} action={<Button size="sm" variant="secondary" onClick={() => setPicker(true)}><Plus className="size-4" aria-hidden />{t("nutrition.addIngredient")}</Button>} />
          <CardBody>
            <ul className="space-y-2">
              {r.ingredients.map((i) => (
                <li key={i.key} className="flex flex-wrap items-center gap-2">
                  <span className="min-w-40 flex-1 text-sm">{i.food.name}{i.food.brand ? <span className="text-fg-3"> · {i.food.brand}</span> : null}</span>
                  <label className="flex items-center gap-1 text-sm">
                    <span className="sr-only">{t("nutrition.amount")} {i.food.name}</span>
                    <Input className="h-10 w-24" type="number" min={1} max={10000} value={i.amount}
                      onChange={(e) => setR({ ...r, ingredients: r.ingredients.map((x) => x.key === i.key ? { ...x, amount: Math.max(1, Number(e.target.value) || 1) } : x) })} />
                    {i.food.unit}
                  </label>
                  <Button size="sm" variant="ghost" aria-label={t("nutrition.editor.removeItem")} onClick={() => setR({ ...r, ingredients: r.ingredients.filter((x) => x.key !== i.key) })}><Trash2 className="size-4" aria-hidden /></Button>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
        <Card className="p-4">
          <label className="block space-y-1 text-sm"><span>{t("nutrition.instructions")}</span>
            <Textarea rows={6} value={r.instructions} maxLength={10000} onChange={(e) => setR({ ...r, instructions: e.target.value })} /></label>
        </Card>
      </div>
      <aside className="space-y-4">
        <Card>
          <CardHeader title={t("nutrition.perServing")} />
          <CardBody><MacroSummary totals={calc.perServing} className="!grid-cols-2" /></CardBody>
        </Card>
        <Card>
          <CardHeader title={`${t("nutrition.total")} (${Math.round(calc.weight)} g/ml)`} />
          <CardBody><MacroSummary totals={calc.total} className="!grid-cols-2" /></CardBody>
        </Card>
        <Button className="w-full" onClick={save} loading={pending} disabled={!r.name.trim()}>{t("common.save")}</Button>
      </aside>
      <ItemPicker resolve={resolveBaseFoodAction} open={picker} onClose={() => setPicker(false)} search={search}
        onPick={(item, amount) => item.kind === "food" && setR((cur) => ({ ...cur, ingredients: [...cur.ingredients, { key: crypto.randomUUID(), food: item, amount, note: "" }].slice(0, 60) }))} />
    </div>
  );
}
