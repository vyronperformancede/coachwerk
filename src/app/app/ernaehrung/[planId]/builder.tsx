"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Copy, Plus, Trash2 } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/form";
import { cn } from "@/components/ui/cn";
import { ItemPicker } from "@/components/nutrition/item-picker";
import { MacroSummary } from "@/components/nutrition/macro-summary";
import { sumNutrients } from "@/lib/nutrition/calc";
import { itemNutrients, type EditorDay, type EditorMeal } from "@/lib/nutrition/plan";
import { setSaveStatus, useSaveStatus } from "@/lib/save-status";
import { DAY_KINDS, MEAL_SLOTS, type MealSlot, type NutritionStructure } from "@/lib/validation/nutrition";
import { saveNutritionStructureAction, searchItemsAction, resolveBaseFoodAction } from "../actions";

const AUTOSAVE_MS = 1200;
const key = () => crypto.randomUUID();

function toStructure(days: EditorDay[]): NutritionStructure {
  return days.map((d) => ({
    name: d.name.trim() || "Tag", kind: d.kind, weekdays: [...d.weekdays].sort(),
    kcal_target: d.kcal_target, protein_target_g: d.protein_target_g, carbs_target_g: d.carbs_target_g, fat_target_g: d.fat_target_g,
    fiber_target_g: d.fiber_target_g, water_target_ml: d.water_target_ml, notes: d.notes || null,
    kcal_tolerance_pct: d.kcal_tolerance_pct ?? null, macro_tolerance_pct: d.macro_tolerance_pct ?? null,
    meals: d.meals.map((m) => ({
      slot: m.slot, name: m.name || null, time_hint: m.time_hint || null, notes: m.notes || null,
      items: m.items.map((i) => ({
        food_id: i.ref.kind === "food" ? i.ref.id : null, recipe_id: i.ref.kind === "recipe" ? i.ref.id : null,
        amount: i.amount, alternative_group: i.alternative_group, notes: i.notes || null,
      })),
    })),
  }));
}

export function dayTotals(d: EditorDay) {
  // Bei Alternativen zählt die erste Option der Gruppe
  return sumNutrients(d.meals.flatMap((m) => {
    const seen = new Set<number>();
    return m.items.filter((i) => {
      if (i.alternative_group == null) return true;
      if (seen.has(i.alternative_group)) return false;
      seen.add(i.alternative_group);
      return true;
    }).map((i) => itemNutrients(i.ref, i.amount));
  }));
}

export function NutritionBuilder({ versionId, initial }: { versionId: string; initial: EditorDay[] }) {
  const { t } = useT();
  const [days, setDays] = useState<EditorDay[]>(initial);
  const [active, setActive] = useState(0);
  const [picker, setPicker] = useState<string | null>(null);
  const status = useSaveStatus();
  const [saveError, setSaveError] = useState<string | null>(null);
  const first = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(days);
  useEffect(() => { latest.current = days; }, [days]);
  const search = useCallback((q: string) => searchItemsAction(q, true), []);

  const save = useCallback(async () => {
    setSaveStatus("saving");
    const res = await saveNutritionStructureAction(versionId, toStructure(latest.current));
    if (res.ok) { setSaveStatus("saved"); setSaveError(null); } else { setSaveStatus("error"); setSaveError(res.error ?? "errors.generic"); }
  }, [versionId]);

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    setSaveStatus("dirty");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(save, AUTOSAVE_MS);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [days, save]);
  useEffect(() => () => setSaveStatus("saved"), []);

  const day = days[Math.min(active, days.length - 1)];
  const dIdx = day ? days.indexOf(day) : -1;
  const updateDay = (patch: Partial<EditorDay>) => setDays((ds) => ds.map((d, i) => (i === dIdx ? { ...d, ...patch } : d)));
  const updateMeal = (mk: string, fn: (m: EditorMeal) => EditorMeal) => updateDay({ meals: day.meals.map((m) => (m.key === mk ? fn(m) : m)) });
  const totals = useMemo(() => (day ? dayTotals(day) : null), [day]);
  const conflict = useMemo(() => {
    const seen = new Set<number>();
    for (const d of days) for (const w of d.weekdays) { if (seen.has(w)) return true; seen.add(w); }
    return false;
  }, [days]);

  const addDay = () => {
    const used = new Set(days.flatMap((d) => d.weekdays));
    const kind = days.length === 0 ? "training" : days.length === 1 ? "rest" : "custom";
    setDays((ds) => [...ds, {
      key: key(), name: t(`nutrition.dayKinds.${kind}` as MessageKey), kind, weekdays: [0, 1, 2, 3, 4, 5, 6].filter((w) => !used.has(w)).slice(0, days.length === 0 ? 4 : 7),
      kcal_target: null, protein_target_g: null, carbs_target_g: null, fat_target_g: null, fiber_target_g: null, water_target_ml: null, notes: "",
      meals: [],
    }]);
    setActive(days.length);
  };

  const statusLabel = status === "saving" ? t("training.editor.saving") : status === "dirty" ? t("training.editor.unsaved")
    : status === "error" ? `${t("training.editor.saveError")}: ${t((saveError ?? "errors.generic") as MessageKey)}` : t("training.editor.saved");

  const num = (v: string) => (v.trim() === "" ? null : Math.max(0, Math.round(Number(v.replace(",", "."))) || 0));

  return (
    <div className="space-y-4">
      <div className="sticky top-0 z-10 -mx-1 flex flex-wrap items-center gap-2 bg-bg/95 px-1 py-2 backdrop-blur">
        <div role="tablist" aria-label={t("nutrition.plans")} className="flex flex-1 gap-1 overflow-x-auto">
          {days.map((d, i) => (
            <button key={d.key} role="tab" type="button" aria-selected={i === dIdx} onClick={() => setActive(i)}
              className={cn("min-h-11 whitespace-nowrap rounded-lg border px-3 text-sm", i === dIdx ? "border-gold text-fg" : "border-line text-fg-3 hover:text-fg")}>
              {d.name}
            </button>
          ))}
          <Button size="sm" variant="ghost" onClick={addDay} disabled={days.length >= 14}><Plus className="size-4" aria-hidden />{t("nutrition.editor.addDay")}</Button>
        </div>
        <p role="status" aria-live="polite" className={cn("text-xs", status === "error" ? "text-danger" : "text-fg-3")}>
          {statusLabel}{status === "error" && <button type="button" className="ml-2 underline" onClick={save}>{t("errors.tryAgain")}</button>}
        </p>
      </div>

      {conflict && <Alert tone="warning">{t("nutrition.editor.weekdayConflict")}</Alert>}
      {!day ? <Card className="p-6 text-center text-fg-3">{t("nutrition.editor.noDays")}</Card> : (
        <>
          <Card className="space-y-4 p-4">
            <div className="grid gap-3 sm:grid-cols-[1fr_180px_auto] sm:items-end">
              <label className="space-y-1 text-sm"><span className="text-fg-2">{t("nutrition.editor.dayName")}</span>
                <Input value={day.name} maxLength={80} onChange={(e) => updateDay({ name: e.target.value })} /></label>
              <label className="space-y-1 text-sm"><span className="text-fg-2">{t("nutrition.editor.dayKind")}</span>
                <Select value={day.kind} onChange={(e) => updateDay({ kind: e.target.value as EditorDay["kind"] })}>
                  {DAY_KINDS.map((k) => <option key={k} value={k}>{t(`nutrition.dayKinds.${k}` as MessageKey)}</option>)}
                </Select></label>
              <div className="flex gap-1">
                <Button size="sm" variant="secondary" disabled={days.length >= 14}
                  onClick={() => { setDays((ds) => [...ds, { ...day, key: key(), name: `${day.name} 2`, weekdays: [], meals: day.meals.map((m) => ({ ...m, key: key(), items: m.items.map((i) => ({ ...i, key: key() })) })) }]); setActive(days.length); }}>
                  <Copy className="size-4" aria-hidden />{t("nutrition.editor.duplicateDay")}
                </Button>
                <Button size="sm" variant="ghost" aria-label={t("nutrition.editor.removeDay")} onClick={() => { setDays((ds) => ds.filter((_, i) => i !== dIdx)); setActive(Math.max(0, dIdx - 1)); }}>
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              </div>
            </div>
            <fieldset>
              <legend className="mb-2 text-sm text-fg-2">{t("nutrition.editor.weekdays")}</legend>
              <div className="flex flex-wrap gap-2">
                {[0, 1, 2, 3, 4, 5, 6].map((w) => (
                  <label key={w} className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1 rounded-lg border border-line px-2 text-sm has-[:checked]:border-gold has-[:checked]:text-gold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-gold">
                    <input type="checkbox" className="sr-only" checked={day.weekdays.includes(w)}
                      onChange={(e) => updateDay({ weekdays: e.target.checked ? [...day.weekdays, w] : day.weekdays.filter((x) => x !== w) })} />
                    {t(`training.weekdaysShort.${w}` as MessageKey)}
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <legend className="mb-2 text-sm text-fg-2">{t("nutrition.editor.targets")}</legend>
              {([["kcal_target", t("nutrition.kcal")], ["protein_target_g", `${t("nutrition.protein")} (g)`], ["carbs_target_g", `${t("nutrition.carbs")} (g)`],
                ["fat_target_g", `${t("nutrition.fat")} (g)`], ["fiber_target_g", `${t("nutrition.fiber")} (g)`], ["water_target_ml", t("nutrition.editor.water")],
                ["kcal_tolerance_pct", t("nutritionExt.kcalTolerance")], ["macro_tolerance_pct", t("nutritionExt.macroTolerance")]] as const).map(([k, label]) => (
                <label key={k} className="space-y-1 text-xs text-fg-3">{label}
                  <Input className="h-10" inputMode="numeric" value={day[k] ?? ""} onChange={(e) => updateDay({ [k]: num(e.target.value) } as Partial<EditorDay>)} />
                </label>
              ))}
            </fieldset>
            {totals && (
              <div className="rounded-lg border border-line p-3">
                <p className="mb-2 text-xs text-fg-3">{t("nutrition.editor.planned")}</p>
                <MacroSummary totals={totals} targets={{ kcal: day.kcal_target, protein_g: day.protein_target_g, carbs_g: day.carbs_target_g, fat_g: day.fat_target_g }}
                  tolerance={{ kcal: day.kcal_tolerance_pct, macro: day.macro_tolerance_pct }} />
              </div>
            )}
          </Card>

          {day.meals.length === 0 && <p className="text-sm text-fg-3">{t("nutrition.editor.noMeals")}</p>}
          <ol className="space-y-3">
            {day.meals.map((m, mi) => {
              const mt = sumNutrients(m.items.map((i) => itemNutrients(i.ref, i.amount)));
              return (
                <li key={m.key}>
                  <Card className="p-4" data-testid={`meal-${mi}`}>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="sr-only" htmlFor={`slot-${m.key}`}>{t("nutrition.editor.mealName")}</label>
                      <Select id={`slot-${m.key}`} className="h-10 w-40" value={m.slot} onChange={(e) => updateMeal(m.key, (x) => ({ ...x, slot: e.target.value as MealSlot }))}>
                        {MEAL_SLOTS.map((s) => <option key={s} value={s}>{t(`nutrition.slots.${s}` as MessageKey)}</option>)}
                      </Select>
                      <Input className="h-10 min-w-32 flex-1" value={m.name} maxLength={80} placeholder={t("nutrition.editor.mealName")} aria-label={t("nutrition.editor.mealName")}
                        onChange={(e) => updateMeal(m.key, (x) => ({ ...x, name: e.target.value }))} />
                      <Input className="h-10 w-28" type="time" value={m.time_hint} aria-label={t("nutrition.editor.time")} onChange={(e) => updateMeal(m.key, (x) => ({ ...x, time_hint: e.target.value }))} />
                      <Button size="sm" variant="ghost" aria-label={t("training.editor.moveUp")} disabled={mi === 0}
                        onClick={() => { const ms = [...day.meals]; [ms[mi - 1], ms[mi]] = [ms[mi], ms[mi - 1]]; updateDay({ meals: ms }); }}><ChevronUp className="size-4" aria-hidden /></Button>
                      <Button size="sm" variant="ghost" aria-label={t("training.editor.moveDown")} disabled={mi === day.meals.length - 1}
                        onClick={() => { const ms = [...day.meals]; [ms[mi + 1], ms[mi]] = [ms[mi], ms[mi + 1]]; updateDay({ meals: ms }); }}><ChevronDown className="size-4" aria-hidden /></Button>
                      <Button size="sm" variant="ghost" aria-label={t("nutrition.editor.removeMeal")} onClick={() => updateDay({ meals: day.meals.filter((x) => x.key !== m.key) })}><Trash2 className="size-4" aria-hidden /></Button>
                    </div>
                    <ul className="mt-3 space-y-2">
                      {m.items.map((i, ii) => {
                        const n = itemNutrients(i.ref, i.amount);
                        const isAlt = ii > 0 && i.alternative_group != null && m.items[ii - 1].alternative_group === i.alternative_group;
                        return (
                          <li key={i.key} className={cn("flex flex-wrap items-center gap-2 rounded-lg bg-bg-2 p-2", isAlt && "ml-6 border-l-2 border-gold/50")}>
                            {isAlt && <span className="text-xs text-gold">{t("nutrition.editor.alternativeShort")}</span>}
                            <span className="min-w-36 flex-1 text-sm">{i.ref.name}{i.ref.kind === "recipe" && <span className="ml-1 text-xs text-gold">({t("nutrition.editor.recipeBadge")})</span>}</span>
                            <label className="flex items-center gap-1 text-sm">
                              <span className="sr-only">{t("nutrition.amount")} {i.ref.name}</span>
                              <Input className="h-10 w-20" inputMode="decimal" value={i.amount}
                                onChange={(e) => { const v = Number(e.target.value.replace(",", ".")); if (v > 0 && v <= 10000) updateMeal(m.key, (x) => ({ ...x, items: x.items.map((y) => y.key === i.key ? { ...y, amount: v } : y) })); }} />
                              <span className="text-fg-3">{i.ref.kind === "food" ? i.ref.unit : t("nutrition.serving")}</span>
                            </label>
                            <span className="w-24 text-right text-xs tabular-nums text-fg-3">{n.kcal ?? "?"} kcal · P {n.protein_g ?? "?"}</span>
                            {ii > 0 && (
                              <label className="flex min-h-10 items-center gap-1 text-xs text-fg-3" title={t("nutrition.editor.alternative")}>
                                <input type="checkbox" checked={isAlt} className="accent-[var(--cw-accent)]"
                                  onChange={(e) => updateMeal(m.key, (x) => {
                                    const items = [...x.items];
                                    const prev = items[ii - 1];
                                    const group = prev.alternative_group ?? ii;
                                    if (e.target.checked) { items[ii - 1] = { ...prev, alternative_group: group }; items[ii] = { ...items[ii], alternative_group: group }; }
                                    else items[ii] = { ...items[ii], alternative_group: null };
                                    return { ...x, items };
                                  })} />
                                {t("nutrition.editor.alternativeShort")}
                              </label>
                            )}
                            <Button size="sm" variant="ghost" aria-label={t("nutrition.editor.removeItem")} onClick={() => updateMeal(m.key, (x) => ({ ...x, items: x.items.filter((y) => y.key !== i.key) }))}>
                              <Trash2 className="size-4" aria-hidden />
                            </Button>
                          </li>
                        );
                      })}
                    </ul>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <Button size="sm" variant="secondary" onClick={() => setPicker(m.key)} disabled={m.items.length >= 40}><Plus className="size-4" aria-hidden />{t("nutrition.editor.addItem")}</Button>
                      <span className="text-xs tabular-nums text-fg-3">{Math.round(mt.values.kcal)}{mt.incomplete.kcal ? "*" : ""} kcal · {t("nutrition.abbr.protein")} {Math.round(mt.values.protein_g)} · {t("nutrition.abbr.carbs")} {Math.round(mt.values.carbs_g)} · {t("nutrition.abbr.fat")} {Math.round(mt.values.fat_g)}</span>
                    </div>
                  </Card>
                </li>
              );
            })}
          </ol>
          <Button variant="secondary" disabled={day.meals.length >= 12}
            onClick={() => updateDay({ meals: [...day.meals, { key: key(), slot: MEAL_SLOTS[Math.min(day.meals.length, 3)], name: "", time_hint: "", notes: "", items: [] }] })}>
            <Plus className="size-4" aria-hidden />{t("nutrition.editor.addMeal")}
          </Button>
        </>
      )}
      <ItemPicker resolve={resolveBaseFoodAction} open={picker !== null} onClose={() => setPicker(null)} search={search}
        onPick={(ref, amount) => picker && updateMeal(picker, (m) => ({ ...m, items: [...m.items, { key: key(), ref, amount, alternative_group: null, notes: "" }].slice(0, 40) }))} />
    </div>
  );
}
