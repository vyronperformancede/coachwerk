import { getT } from "@/i18n/server";
import type { EditorDay } from "@/lib/nutrition/plan";
import { buildShoppingItems, dayTypeCounts, formatAmount, groupByCategory, periodDates } from "@/lib/nutrition/shopping";
import { toShopDays } from "@/server/shopping";
import { Card, CardBody, CardHeader } from "@/components/ui/card";

/** Einkaufsliste für eine Woche (Montag bis Sonntag), nach Abteilungen sortiert – für Coach-Ansicht und Druck. */
export async function ShoppingList({ days, title }: { days: EditorDay[]; title?: string }) {
  const { t, locale } = await getT();
  const shopDays = toShopDays(days);
  // Woche ab einem beliebigen Montag: Es zählt nur, wie oft jeder Wochentag vorkommt
  const items = buildShoppingItems(shopDays, dayTypeCounts(shopDays, periodDates("2026-01-05", 7)), 1);
  if (!items.length) return null;
  return (
    <Card className="break-inside-avoid" data-testid="shopping-list">
      <CardHeader title={title ?? t("nutrition.editor.shoppingList")} description={<span className="print:hidden">{t("shopping.coach.hint")}</span>} />
      <CardBody className="space-y-3">
        {groupByCategory(items).map((g) => (
          <section key={g.category} className="break-inside-avoid">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-gold">{t(`shopping.categories.${g.category}`)}</h3>
            <ul className="grid gap-x-6 text-sm sm:grid-cols-2">
              {g.items.map((i) => (
                <li key={i.key} className="flex justify-between gap-2 border-b border-line/50 py-1">
                  <span className="min-w-0 break-words">{i.name}</span>
                  <span className="shrink-0 tabular-nums text-fg-2">{formatAmount(i.amount, i.unit, locale)}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </CardBody>
    </Card>
  );
}
