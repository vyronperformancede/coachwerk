"use client";

import Link from "next/link";
import { useCallback, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Droplet, Plus, Save, Trash2 } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { Input } from "@/components/ui/form";
import { sumNutrients } from "@/lib/nutrition/calc";
import { itemNutrients, type EditorDay, type ItemRef } from "@/lib/nutrition/plan";
import { MEAL_SLOTS, type MealSlot } from "@/lib/validation/nutrition";
import { addLogAction, addQuickLogAction, applySavedMealAction, copyDayMealAction, copyPlanMealAction, deleteLogAction, saveMealTemplateAction, setWaterAction, toggleFavoriteAction } from "./actions";
import { DaySummary, type DayGoals } from "./day-summary";
import { AddEntryDialog } from "./add-entry";
import { MealPhotoButton, MealPhotoDialog, MealPhotoStrip, type MealPhoto } from "./meal-photos";

export interface DiaryLog {
  id: string; slot: MealSlot; name: string; amount: number; unit: string;
  kcal: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null; fiber_g: number | null;
  food_id: string | null; recipe_id: string | null; portion_label: string | null;
}

const MAIN_SLOTS: MealSlot[] = ["breakfast", "lunch", "dinner", "snack"];

export function Diary({ date, yesterday, hideCalories, planName, planDay, goals, logs, waterMl, feedback, savedMeals, favoriteIds, week, yesterdaySlots, photos, canChat }: {
  date: string; yesterday: string; hideCalories: boolean; planName: string | null; planDay: EditorDay | null; goals: DayGoals; logs: DiaryLog[]; waterMl: number;
  feedback: string[]; savedMeals: { id: string; name: string }[]; favoriteIds: string[];
  week: { date: string; kcal: number; protein: number; count: number }[]; yesterdaySlots: MealSlot[];
  /** Mahlzeitenfotos des Tages; canChat = Kunde eines Coaches (Kommentare/Antworten möglich) */
  photos: MealPhoto[]; canChat: boolean;
}) {
  const { t } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [addSlot, setAddSlot] = useState<MealSlot | null>(null);
  const [editLog, setEditLog] = useState<DiaryLog | null>(null);
  const [templateFor, setTemplateFor] = useState<MealSlot | null>(null);
  const [templateName, setTemplateName] = useState("");
  const [favorites, setFavorites] = useState(() => new Set(favoriteIds));
  const [openPhotoId, setOpenPhotoId] = useState<string | null>(null);
  const openPhoto = photos.find((p) => p.id === openPhotoId) ?? null;

  const run = useCallback((fn: () => Promise<{ ok: boolean; error?: string }>, success?: string) => start(async () => {
    setError(null);
    setNotice(null);
    if (!navigator.onLine) { setError("diary.offline"); return; }
    try {
      const r = await fn();
      if (!r.ok) setError(r.error ?? "errors.generic"); else { if (success) setNotice(success); router.refresh(); }
    } catch { setError("diary.offline"); }
  }), [router]);

  const totals = useMemo(() => sumNutrients(logs.map((l) => ({ kcal: l.kcal, protein_g: l.protein_g, carbs_g: l.carbs_g, fat_g: l.fat_g, fiber_g: l.fiber_g }))), [logs]);
  const slots = MEAL_SLOTS.filter((s) => logs.some((l) => l.slot === s) || photos.some((p) => p.slot === s) || planDay?.meals.some((m) => m.slot === s) || MAIN_SLOTS.includes(s));
  const waterTarget = planDay?.water_target_ml ?? null;
  const maxWeek = Math.max(1, ...week.map((d) => (hideCalories ? d.protein : d.kcal)));
  const kcalAfterNow = goals.kcal ? goals.kcal - totals.values.kcal : null;
  const unitText = (l: DiaryLog) => (l.unit === "serving" ? `${Number(l.amount)} × ${t("nutrition.serving")}` : `${Number(l.amount)} ${l.unit}`);

  return (
    <div className="space-y-3">
      {error && <Alert tone="warning">{t(error as MessageKey)}</Alert>}
      {notice && <p role="status" className="text-sm text-success">{notice}</p>}

      <DaySummary totals={totals} goals={goals} hideCalories={hideCalories} />
      {(planDay || planName) && <p className="px-1 text-xs text-fg-3">{planDay ? t("diary.planToday", { name: planDay.name }) : null}{planName ? ` · ${planName}` : ""}</p>}

      {feedback.length > 0 && (
        <Card className="border-gold/40">
          <CardHeader title={t("diary.feedback")} />
          <CardBody><ul className="space-y-1 text-sm">{feedback.map((f, i) => <li key={i}>{f}</li>)}</ul></CardBody>
        </Card>
      )}

      {slots.map((slot) => {
        const entries = logs.filter((l) => l.slot === slot);
        const slotPhotos = photos.filter((p) => p.slot === slot);
        const planned = planDay?.meals.filter((m) => m.slot === slot) ?? [];
        const st = sumNutrients(entries.map((l) => ({ kcal: l.kcal, protein_g: l.protein_g, carbs_g: l.carbs_g, fat_g: l.fat_g, fiber_g: l.fiber_g })));
        const slotName = t(`nutrition.slots.${slot}` as MessageKey);
        return (
          <section key={slot} data-testid={`slot-${slot}`} className="overflow-hidden rounded-xl border border-line bg-surface" aria-labelledby={`slot-h-${slot}`}>
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <h2 id={`slot-h-${slot}`} className="font-semibold">{slotName}</h2>
                <p className="text-xs tabular-nums text-fg-3">
                  {entries.length === 0 && planned.length > 0 ? t("diary2.planSuggestion")
                    : `${hideCalories ? "" : `${Math.round(st.values.kcal)}${st.incomplete.kcal ? "*" : ""} kcal · `}${t("nutrition.abbr.protein")} ${Math.round(st.values.protein_g)} · ${t("nutrition.abbr.carbs")} ${Math.round(st.values.carbs_g)} · ${t("nutrition.abbr.fat")} ${Math.round(st.values.fat_g)}`}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <MealPhotoButton slot={slot} slotName={slotName} date={date} onError={(e) => { setNotice(null); setError(e); }} onDone={(k) => { setError(null); setNotice(t(k as MessageKey)); }} />
                <button type="button" onClick={() => setAddSlot(slot)} aria-label={t("diary.addTo", { slot: slotName })}
                  className="flex size-11 shrink-0 items-center justify-center rounded-full border border-gold text-gold hover:bg-gold hover:text-on-gold">
                  <Plus className="size-5" aria-hidden />
                </button>
              </div>
            </div>
            <MealPhotoStrip photos={slotPhotos} slotName={slotName} date={date} onOpen={(p) => setOpenPhotoId(p.id)} />
            {entries.length > 0 && (
              <ul className="divide-y divide-line border-t border-line">
                {entries.map((l) => {
                  const editable = Boolean(l.food_id || l.recipe_id);
                  const body = (
                    <>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm">{l.name}</span>
                        <span className="block text-xs tabular-nums text-fg-3">
                          {editable
                            ? `${unitText(l)}${l.portion_label ? ` · ${l.portion_label}` : ""} · ${t("nutrition.abbr.protein")} ${l.protein_g ?? "?"} · ${t("nutrition.abbr.carbs")} ${l.carbs_g ?? "?"} · ${t("nutrition.abbr.fat")} ${l.fat_g ?? "?"}`
                            : [t("diary2.quickName"), l.protein_g != null && `${t("nutrition.abbr.protein")} ${l.protein_g}`, l.carbs_g != null && `${t("nutrition.abbr.carbs")} ${l.carbs_g}`, l.fat_g != null && `${t("nutrition.abbr.fat")} ${l.fat_g}`].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      {!hideCalories && <span className="shrink-0 text-sm tabular-nums">{l.kcal === null ? t("nutrition.unknown") : `${Math.round(Number(l.kcal))} kcal`}</span>}
                    </>
                  );
                  return (
                    <li key={l.id} className="flex items-center gap-1 pl-4 pr-1">
                      {editable ? (
                        <button type="button" className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2 text-left" aria-label={t("diary2.editEntry", { name: l.name })} onClick={() => setEditLog(l)}>{body}</button>
                      ) : <div className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2">{body}</div>}
                      <Button size="sm" variant="ghost" aria-label={`${t("diary.delete")}: ${l.name}`} disabled={pending} onClick={() => run(() => deleteLogAction(l.id))}>
                        <Trash2 className="size-4" aria-hidden />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
            {planned.map((m) => (
              <div key={m.key} className="mx-4 mb-3 rounded-lg border border-dashed border-line p-3 text-sm">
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
            {entries.length > 0 && (
              <div className="flex flex-wrap gap-2 border-t border-line px-3 py-2">
                {templateFor === slot ? (
                  <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); run(async () => { const r = await saveMealTemplateAction(date, slot, templateName); if (r.ok) { setTemplateFor(null); setTemplateName(""); } return r; }, t("diary.savedMealSaved")); }}>
                    <label className="sr-only" htmlFor={`tpl-${slot}`}>{t("diary.saveMealName")}</label>
                    <Input id={`tpl-${slot}`} className="h-10 w-40" value={templateName} maxLength={80} required placeholder={t("diary.saveMealName")} onChange={(e) => setTemplateName(e.target.value)} />
                    <Button type="submit" size="sm" loading={pending}>{t("common.save")}</Button>
                  </form>
                ) : (
                  <Button size="sm" variant="ghost" onClick={() => setTemplateFor(slot)}><Save className="size-4" aria-hidden />{t("diary.saveMeal")}</Button>
                )}
              </div>
            )}
          </section>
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

      <Card>
        <CardHeader title={t("diary.week")} description={`${t("diary.avg")}: ${Math.round(week.reduce((s, d) => s + (hideCalories ? d.protein : d.kcal), 0) / Math.max(1, week.filter((d) => d.count).length))} ${hideCalories ? "g Protein" : "kcal"}`}  action={<Link href={`/kunde/ernaehrung/woche?date=${date}`} className="text-sm text-gold underline-offset-2 hover:underline">{t("diary2.weekLink")}</Link>} />
        <CardBody>
          <ol className="flex h-28 items-end gap-2" aria-label={t("diary.week")}>
            {week.map((d) => {
              const v = hideCalories ? d.protein : d.kcal;
              return (
                <li key={d.date} className="flex flex-1 flex-col items-center gap-1">
                  <div className={d.date === date ? "w-full rounded-t bg-gold" : "w-full rounded-t bg-gold/40"} style={{ height: `${Math.max(2, (v / maxWeek) * 88)}px` }} title={`${d.date}: ${Math.round(v)}`} />
                  <span className="text-[10px] text-fg-3">{d.date.slice(8)}.</span>
                  <span className="sr-only">{Math.round(v)}</span>
                </li>
              );
            })}
          </ol>
        </CardBody>
      </Card>

      <MealPhotoDialog photo={openPhoto} date={date} canChat={canChat} onClose={() => setOpenPhotoId(null)} />

      <AddEntryDialog
        open={addSlot !== null || editLog !== null}
        slot={editLog?.slot ?? addSlot ?? "other"}
        date={date}
        yesterday={yesterday}
        yesterdaySlots={yesterdaySlots}
        editLog={editLog}
        hideCalories={hideCalories}
        kcalLeft={kcalAfterNow === null ? null : kcalAfterNow + (editLog ? Number(editLog.kcal ?? 0) : 0)}
        favorites={favorites}
        savedMeals={savedMeals}
        onToggleFavorite={(id, on) => { setFavorites((f) => { const n = new Set(f); if (on) n.add(id); else n.delete(id); return n; }); toggleFavoriteAction(id, on); }}
        onClose={() => { setAddSlot(null); setEditLog(null); }}
        onAdd={(ref: ItemRef, amount: number, unit: "g" | "ml" | "serving", slot: MealSlot, portionLabel: string | null) => run(() => addLogAction({
          id: editLog?.id ?? crypto.randomUUID(), log_date: date, slot,
          food_id: ref.kind === "food" ? ref.id : null, recipe_id: ref.kind === "recipe" ? ref.id : null, amount, unit, portion_label: portionLabel,
        }), editLog ? undefined : t("diary2.added", { name: ref.name }))}
        onQuick={(entry) => run(() => addQuickLogAction({ id: crypto.randomUUID(), log_date: date, ...entry }))}
        onCopy={(fromSlot, toSlot) => run(() => copyDayMealAction(yesterday, date, fromSlot, toSlot), t("diary2.copied"))}
        onApplySaved={(id, slot) => run(() => applySavedMealAction(id, date, slot), t("diary2.copied"))}
      />
    </div>
  );
}
