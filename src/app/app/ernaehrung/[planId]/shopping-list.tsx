import { getT } from "@/i18n/server";
import { shoppingList } from "@/lib/nutrition/calc";
import type { EditorDay } from "@/lib/nutrition/plan";
import { Card, CardBody, CardHeader } from "@/components/ui/card";

export async function ShoppingList({ days, title }: { days: EditorDay[]; title?: string }) {
  const { t } = await getT();
  const list = shoppingList(days.map((d) => ({
    weekdays: d.weekdays,
    meals: d.meals.map((m) => ({
      items: m.items.map((i) => ({
        amount: i.amount, alternative_group: i.alternative_group,
        food: i.ref.kind === "food" ? { id: i.ref.id, name: i.ref.name, unit: i.ref.unit } : null,
        recipe: i.ref.kind === "recipe" ? { servings: i.ref.servings, ingredients: i.ref.ingredients } : null,
      })),
    })),
  })));
  if (!list.length) return null;
  return (
    <Card className="break-inside-avoid">
      <CardHeader title={title ?? t("nutrition.editor.shoppingList")} />
      <CardBody>
        <ul className="grid gap-1 text-sm sm:grid-cols-2">
          {list.map((i) => (
            <li key={i.foodId} className="flex justify-between gap-2 border-b border-line/50 py-1"><span>{i.name}</span><span className="tabular-nums text-fg-2">{Math.round(i.amount)} {i.unit}</span></li>
          ))}
        </ul>
      </CardBody>
    </Card>
  );
}
