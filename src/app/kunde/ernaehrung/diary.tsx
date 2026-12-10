"use client";

import { useCallback, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Droplet, Plus, Save, Trash2 } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/form";
import { MacroSummary } from "@/components/nutrition/macro-summary";
import { sumNutrients } from "@/lib/nutrition/calc";
import { itemNutrients, type EditorDay, type ItemRef } from "@/lib/nutrition/plan";
import { MEAL_SLOTS, type MealSlot } from "@/lib/validation/nutrition";
import { addLogAction, applySavedMealAction, copyPlanMealAction, deleteLogAction, saveMealTemplateAction, setWaterAction, toggleFavoriteAction } from "./actions";
import { AddEntryDialog } from "./add-entry";

export interface DiaryLog {
  id: string; slot: MealSlot; name: string; amount: number; unit: string;
  kcal: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null; fiber_g: number | null;
  food_id: string | null; recipe_id: string | null;
}

export function Diary({ date, hideCalories, planName, planDay, logs, waterMl, feedback, savedMeals, favoriteIds, week }: {
  date: string; hideCalories: boolean; planName: string | null; planDay: EditorDay | null; logs: DiaryLog[]; waterMl: number;
  feedback: string[]; savedMeals: { id: string; name: string }[]; favoriteIds: string[];
  week: { date: string; kcal: number; protein: number; count: number }[];
}) {
  const { t } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [addSlot, setAddSlot] = useState<MealSlot | null>(null);
  const [templateFor, setTemplateFor] = useState<MealSlot | null>(null);
  const [templateName, setTemplateName] = useState("");
  const [savedSlot, setSavedSlot] = useState<MealSlot>("breakfast");
  const [favorites, setFavorites] = useState(() => new Set(favoriteIds));

  const run = useCallback((fn: () => Promise<{ ok: boolean; error?: string }>) => start(async () => {
    setError(null);
    if (!navigator.onLine) { setError("diary.offline"); return; }
    try {
      const r = await fn();
      if (!r.ok) setError(r.error ?? "errors.generic"); else router.refresh();
    } catch { setError("diary.offline"); }
  }), [router]);

  const totals = useMemo(() => sumNutrients(logs.map((l) => ({ kcal: l.kcal, protein_g: l.protein_g, carbs_g: l.carbs_g, fat_g: l.fat_g, fiber_g: l.fiber_g }))), [logs]);
  const slots = MEAL_SLOTS.filter((s) => logs.some((l) => l.slot === s) || planDay?.meals.some((m) => m.slot === s) || ["breakfast", "lunch", "dinner", "snack"].includes(s));
  const waterTarget = planDay?.water_target_ml ?? null;
  const maxWeek = Math.max(1, ...week.map((d) => (hideCalories ? d.protein : d.kcal)));

  return (
    <div className="space-y-4">
      {error && <Alert tone="warning">{t(error as MessageKey)}</Alert>}

      <Card>
        <CardHeader title={planDay ? t("diary.planToday", { name: planDay.name }) : t("diary.logged")} description={planName ?? undefined} />
        <CardBody>
          <MacroSummary totals={totals} hideCalories={hideCalories}
            targets={planDay ? { kcal: planDay.kcal_target, protein_g: planDay.protein_target_g, carbs_g: planDay.carbs_target_g, fat_g: planDay.fat_target_g } : undefined}
            tolerance={planDay ? { kcal: planDay.kcal_tolerance_pct, macro: planDay.macro_tolerance_pct } : undefined} />
        </CardBody>
      </Card>

      {feedback.length > 0 && (
        <Card className="border-gold/40">
          <CardHeader title={t("diary.feedback")} />
          <CardBody><ul className="space-y-1 text-sm">{feedback.map((f, i) => <li key={i}>{f}</li>)}</ul></CardBody>
        </Card>
      )}

      {slots.map((slot) => {
        const entries = logs.filter((l) => l.slot === slot);
        const planned = planDay?.meals.filter((m) => m.slot === slot) ?? [];
        const st = sumNutrients(entries.map((l) => ({ kcal: l.kcal, protein_g: l.protein_g, carbs_g: l.carbs_g, fat_g: l.fat_g, fiber_g: l.fiber_g })));
        return (
          <Card key={slot} data-testid={`slot-${slot}`}>
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
              <h2 className="font-semibold">{t(`nutrition.slots.${slot}` as MessageKey)}</h2>
              <span className="text-xs tabular-nums text-fg-3">
                {!hideCalories && `${Math.round(st.values.kcal)}${st.incomplete.kcal ? "*" : ""} kcal · `}P {Math.round(st.values.protein_g)} g
              </span>
            </div>
            <div className="space-y-2 p-4">
              {planned.map((m) => (
                <div key={m.key} className="rounded-lg border border-dashed border-line p-3 text-sm">
                  <p className="text-xs text-fg-3">{t("nutrition.editor.planned")}{m.name ? ` · ${m.name}` : ""}{m.time_hint ? ` · ${m.time_hint}` : ""}</p>
                  <ul className="mt-1 space-y-0.5">
                    {m.items.map((i, ii) => {
                      const alt = ii > 0 && i.alternative_group != null && m.items[ii - 1].alternative_group === i.alternative_group;
                      const n = itemNutrients(i.ref, i.amount);
                      return (
                        <li key={i.key} className={alt ? "pl-3 text-fg-2" : ""}>
                          {alt && <span className="mr-1 text-xs text-gold">{t("nutrition.editor.alternativeShort")}</span>}
                          {i.amount} {i.ref.kind === "food" ? i.ref.unit : `× ${t("nutrition.serving")}`} {i.ref.name}
                          {!hideCalories && <span className="ml-1 text-xs text-fg-3">({n.kcal ?? "?"} kcal)</span>}
                        </li>
                      );
                    })}
                  </ul>
                  <Button size="sm" variant="ghost" className="mt-1" disabled={pending} onClick={() => run(() => copyPlanMealAction(m.key, date))}>{t("diary.fromPlan")}</Button>
                </div>
              ))}
              {entries.length === 0 && planned.length === 0 && <p className="text-sm text-fg-3">{t("diary.empty")}</p>}
              <ul className="divide-y divide-line">
                {entries.map((l) => (
                  <li key={l.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <span className="min-w-0">
                      <span className="block truncate">{l.name}</span>
                      <span className="block text-xs text-fg-3 tabular-nums">
                        {Number(l.amount)} {l.unit === "serving" ? `× ${t("nutrition.serving")}` : l.unit}
                        {!hideCalories && ` · ${l.kcal ?? t("nutrition.unknown")} kcal`} · P {l.protein_g ?? "?"} · KH {l.carbs_g ?? "?"} · F {l.fat_g ?? "?"}
                      </span>
                    </span>
                    <Button size="sm" variant="ghost" aria-label={`${t("diary.delete")}: ${l.name}`} disabled={pending} onClick={() => run(() => deleteLogAction(l.id))}>
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={() => setAddSlot(slot)}><Plus className="size-4" aria-hidden />{t("diary.addTo", { slot: t(`nutrition.slots.${slot}` as MessageKey) })}</Button>
                {entries.length > 0 && (templateFor === slot ? (
                  <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); run(async () => { const r = await saveMealTemplateAction(date, slot, templateName); if (r.ok) { setTemplateFor(null); setTemplateName(""); } return r; }); }}>
                    <label className="sr-only" htmlFor={`tpl-${slot}`}>{t("diary.saveMealName")}</label>
                    <Input id={`tpl-${slot}`} className="h-10 w-40" value={templateName} maxLength={80} required placeholder={t("diary.saveMealName")} onChange={(e) => setTemplateName(e.target.value)} />
                    <Button type="submit" size="sm" loading={pending}>{t("common.save")}</Button>
                  </form>
                ) : (
                  <Button size="sm" variant="ghost" onClick={() => setTemplateFor(slot)}><Save className="size-4" aria-hidden />{t("diary.saveMeal")}</Button>
                ))}
              </div>
            </div>
          </Card>
        );
      })}

      <Card>
        <CardHeader title={t("diary.water")} />
        <CardBody className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-lg font-semibold tabular-nums"><Droplet className="size-5 text-info" aria-hidden />{waterMl} ml{waterTarget ? <span className="text-sm font-normal text-fg-3"> / {waterTarget} ml</span> : null}</p>
          <div className="flex gap-2">
            {[250, 500].map((ml) => <Button key={ml} size="sm" variant="secondary" disabled={pending} onClick={() => run(() => setWaterAction(date, Math.min(20000, waterMl + ml)))}>{t("diary.waterAdd", { ml })}</Button>)}
            {waterMl > 0 && <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => setWaterAction(date, 0))}>{t("diary.waterReset")}</Button>}
          </div>
        </CardBody>
      </Card>

      {savedMeals.length > 0 && (
        <Card>
          <CardHeader title={t("diary.savedMeals")} />
          <CardBody className="space-y-2">
            <label className="flex items-center gap-2 text-sm"><span className="text-fg-3">{t("nutrition.editor.mealName")}</span>
              <Select className="h-10 w-44" value={savedSlot} onChange={(e) => setSavedSlot(e.target.value as MealSlot)}>
                {MEAL_SLOTS.map((s) => <option key={s} value={s}>{t(`nutrition.slots.${s}` as MessageKey)}</option>)}
              </Select>
            </label>
            <ul className="divide-y divide-line">
              {savedMeals.map((m) => (
                <li key={m.id} className="flex items-center justify-between py-2 text-sm">
                  <span>{m.name}</span>
                  <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(() => applySavedMealAction(m.id, date, savedSlot))}>{t("diary.useSavedMeal")}</Button>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      )}

      <Card>
        <CardHeader title={t("diary.week")} description={`${t("diary.avg")}: ${Math.round(week.reduce((s, d) => s + (hideCalories ? d.protein : d.kcal), 0) / Math.max(1, week.filter((d) => d.count).length))} ${hideCalories ? "g Protein" : "kcal"}`} />
        <CardBody>
          <ol className="flex h-28 items-end gap-2" aria-label={t("diary.week")}>
            {week.map((d) => {
              const v = hideCalories ? d.protein : d.kcal;
              return (
                <li key={d.date} className="flex flex-1 flex-col items-center gap-1">
                  <div className="w-full rounded-t bg-gold/70" style={{ height: `${Math.max(2, (v / maxWeek) * 88)}px` }} title={`${d.date}: ${Math.round(v)}`} />
                  <span className="text-[10px] text-fg-3">{d.date.slice(8)}.</span>
                  <span className="sr-only">{Math.round(v)}</span>
                </li>
              );
            })}
          </ol>
        </CardBody>
      </Card>

      <AddEntryDialog
        open={addSlot !== null}
        slot={addSlot ?? "other"}
        date={date}
        hideCalories={hideCalories}
        favorites={favorites}
        onToggleFavorite={(id, on) => { setFavorites((f) => { const n = new Set(f); if (on) n.add(id); else n.delete(id); return n; }); toggleFavoriteAction(id, on); }}
        onClose={() => setAddSlot(null)}
        onAdd={(ref: ItemRef, amount: number, unit: "g" | "ml" | "serving") => run(() => addLogAction({
          id: crypto.randomUUID(), log_date: date, slot: addSlot ?? "other",
          food_id: ref.kind === "food" ? ref.id : null, recipe_id: ref.kind === "recipe" ? ref.id : null, amount, unit,
        }))}
      />
    </div>
  );
}
