import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { sumNutrients } from "@/lib/nutrition/calc";
import { itemNutrients, microItems, type EditorDay } from "@/lib/nutrition/plan";
import { MicroTable } from "@/components/nutrition/micro-table";
import { targetRange } from "@/lib/nutrition/micros";
import { Card } from "@/components/ui/card";
import { Badge, EmptyState } from "@/components/ui/feedback";

const fmtT = (target: number, pct?: number | null) => {
  const r = targetRange(target, pct);
  return r && r[0] !== r[1] ? `${r[0]}–${r[1]}` : String(target);
};

/** Lesende Darstellung eines Ernährungsplans (auch für Druck und Kunden-App). */
export async function PlanView({ days, hideCalories = false }: { days: EditorDay[]; hideCalories?: boolean }) {
  const { t } = await getT();
  if (!days.length) return <EmptyState title={t("nutrition.editor.noDays")} />;
  return (
    <div className="space-y-6">
      {days.map((d) => {
        const counted = d.meals.flatMap((m) => {
          const seen = new Set<number>();
          return m.items.filter((i) => (i.alternative_group == null ? true : seen.has(i.alternative_group) ? false : (seen.add(i.alternative_group), true)));
        });
        const total = sumNutrients(counted.map((i) => itemNutrients(i.ref, i.amount)));
        return (
          <section key={d.key} className="break-inside-avoid space-y-3">
            <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold">
              {d.name}<Badge>{t(`nutrition.dayKinds.${d.kind}` as MessageKey)}</Badge>
              <span className="text-sm font-normal text-fg-3">{d.weekdays.map((w) => t(`training.weekdaysShort.${w}` as MessageKey)).join(", ")}</span>
            </h2>
            <p className="text-sm text-fg-2 tabular-nums">
              {!hideCalories && <>{Math.round(total.values.kcal)}{total.incomplete.kcal ? "*" : ""}{d.kcal_target ? ` / ${fmtT(d.kcal_target, d.kcal_tolerance_pct)}` : ""} kcal · </>}
              {t("nutrition.abbr.protein")} {Math.round(total.values.protein_g)}{d.protein_target_g ? ` / ${fmtT(d.protein_target_g, d.macro_tolerance_pct)}` : ""} g ·
              {t("nutrition.abbr.carbs")} {Math.round(total.values.carbs_g)}{d.carbs_target_g ? ` / ${fmtT(d.carbs_target_g, d.macro_tolerance_pct)}` : ""} g ·
              {t("nutrition.abbr.fat")} {Math.round(total.values.fat_g)}{d.fat_target_g ? ` / ${fmtT(d.fat_target_g, d.macro_tolerance_pct)}` : ""} g
              {d.water_target_ml ? ` · ${t("diary.water")} ${d.water_target_ml} ml` : ""}
            </p>
            <div className="grid gap-3 md:grid-cols-2 print:grid-cols-1">
              {d.meals.map((m) => (
                <Card key={m.key} className="break-inside-avoid p-4">
                  <h3 className="font-medium"><span className="text-gold">{t(`nutrition.slots.${m.slot}` as MessageKey)}</span>{m.name && ` · ${m.name}`}{m.time_hint && <span className="text-fg-3"> · {m.time_hint}</span>}</h3>
                  <ul className="mt-2 space-y-1 text-sm">
                    {m.items.map((i, ii) => {
                      const alt = ii > 0 && i.alternative_group != null && m.items[ii - 1].alternative_group === i.alternative_group;
                      const n = itemNutrients(i.ref, i.amount);
                      return (
                        <li key={i.key} className={alt ? "pl-4 text-fg-2" : ""}>
                          {alt && <span className="mr-1 text-xs text-gold">{t("nutrition.editor.alternativeShort")}</span>}
                          {i.amount} {i.ref.kind === "food" ? i.ref.unit : `× ${t("nutrition.serving")}`} {i.ref.name}
                          {!hideCalories && <span className="ml-1 text-xs text-fg-3">({n.kcal ?? "?"} kcal)</span>}
                        </li>
                      );
                    })}
                  </ul>
                </Card>
              ))}
            </div>
            {d.notes && <p className="text-sm text-fg-3">{d.notes}</p>}
            {!hideCalories && <div className="print:hidden"><MicroTable items={microItems(counted)} /></div>}
          </section>
        );
      })}
    </div>
  );
}
