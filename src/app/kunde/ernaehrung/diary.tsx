"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChefHat, ChevronRight, Droplet, Footprints, Minus, Plus, Save, Scale, Trash2, Utensils, X } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { Input } from "@/components/ui/form";
import { sumNutrients } from "@/lib/nutrition/calc";
import { itemNutrients, type EditorDay, type ItemRef } from "@/lib/nutrition/plan";
import { DIARY_SLOTS, MEAL_SLOTS, SLOT_WINDOWS, slotForHour, type MealSlot } from "@/lib/validation/nutrition";
import { cn } from "@/components/ui/cn";
import { intlTag } from "@/i18n/config";
import { addLogAction, addQuickLogAction, applySavedMealAction, copyDayMealAction, copyPlanMealAction, deleteLogAction, saveMealTemplateAction, setWaterAction, toggleFavoriteAction } from "./actions";
import { DaySummary, type DayGoals, type WeekView } from "./day-summary";
import { AddEntryDialog } from "./add-entry";
import { MealPhotoButton, MealPhotoDialog, MealPhotoStrip, type MealPhoto } from "./meal-photos";

export interface DiaryLog {
  id: string; slot: MealSlot; name: string; amount: number; unit: string;
  kcal: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null; fiber_g: number | null;
  food_id: string | null; recipe_id: string | null; portion_label: string | null;
}


export function Diary({ date, today, yesterday, hideCalories, planName, planDay, goals, logs, waterMl, feedback, savedMeals, favoriteIds, yesterdaySlots, photos, canChat, week = null }: {
  date: string; today: string; yesterday: string; hideCalories: boolean; planName: string | null; planDay: EditorDay | null; goals: DayGoals; logs: DiaryLog[]; waterMl: number; week?: WeekView | null;
  feedback: string[]; savedMeals: { id: string; name: string }[]; favoriteIds: string[];
  yesterdaySlots: MealSlot[];
  /** Mahlzeitenfotos des Tages; canChat = Kunde eines Coaches (Kommentare/Antworten möglich) */
  photos: MealPhoto[]; canChat: boolean;
}) {
  const { t, locale } = useT();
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
  // Tagebuch-Reihenfolge wie gewohnt: Frühstück, Snack 1, Mittag, Snack 2, Abend, Snack 3; weitere nur mit Inhalt
  const used = (s: MealSlot) => logs.some((l) => l.slot === s) || photos.some((p) => p.slot === s) || planDay?.meals.some((m) => m.slot === s);
  const slots: MealSlot[] = [...DIARY_SLOTS, ...MEAL_SLOTS.filter((s) => !(DIARY_SLOTS as readonly MealSlot[]).includes(s) && used(s))];
  const waterTarget = planDay?.water_target_ml ?? null;
  const [sheet, setSheet] = useState(false);
  const kcalAfterNow = goals.kcal ? goals.kcal - totals.values.kcal : null;
  const hh = (h: number) => `${String(h % 24).padStart(2, "0")}:00`;
  const liters = (ml: number) => new Intl.NumberFormat(intlTag(locale), { maximumFractionDigits: 2 }).format(ml / 1000);
  const unitText = (l: DiaryLog) => (l.unit === "serving" ? `${Number(l.amount)} × ${t("nutrition.serving")}` : `${Number(l.amount)} ${l.unit}`);

  return (
    <div className="space-y-3">
      {error && <Alert tone="warning">{t(error as MessageKey)}</Alert>}
      {notice && <p role="status" className="text-sm text-success">{notice}</p>}

      <DaySummary totals={totals} goals={goals} hideCalories={hideCalories} week={week} />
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
        const win = SLOT_WINDOWS[slot];
        return (
          <section key={slot} data-testid={`slot-${slot}`} className="overflow-hidden rounded-xl border border-line bg-surface" aria-labelledby={`slot-h-${slot}`}>
            <div className="flex items-center gap-1 py-1 pl-1 pr-2">
              <button type="button" onClick={() => setAddSlot(slot)} aria-label={t("diary.addTo", { slot: slotName })} data-testid={`add-${slot}`}
                className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-lg px-2 text-left hover:bg-surface-2">
                <Plus className="size-6 shrink-0 text-gold" aria-hidden />
                <span className="min-w-0 flex-1">
                  <h2 id={`slot-h-${slot}`} className="truncate font-semibold">{slotName}</h2>
                  <span className="block text-xs tabular-nums text-fg-3">
                    {entries.length === 0
                      ? (planned.length > 0 ? t("diary2.planSuggestion") : win ? t("diary3.window", { from: hh(win[0]), to: hh(win[1]) }) : t("diary3.empty"))
                      : `${t("nutrition.abbr.protein")} ${Math.round(st.values.protein_g)} · ${t("nutrition.abbr.carbs")} ${Math.round(st.values.carbs_g)} · ${t("nutrition.abbr.fat")} ${Math.round(st.values.fat_g)}`}
                  </span>
                </span>
                {entries.length > 0 && !hideCalories && <span className="shrink-0 text-sm font-semibold tabular-nums">{Math.round(st.values.kcal)}{st.incomplete.kcal ? "*" : ""} kcal</span>}
              </button>
              <MealPhotoButton slot={slot} slotName={slotName} date={date} onError={(e) => { setNotice(null); setError(e); }} onDone={(k) => { setError(null); setNotice(t(k as MessageKey)); }} />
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
                      {l.recipe_id && (
                        <Link href={`/kunde/ernaehrung/rezept/${l.recipe_id}`} className="grid min-h-11 w-10 shrink-0 place-items-center text-fg-3 hover:text-gold" aria-label={`${t("nutriTools.cook.link")}: ${l.name}`} data-testid="cook-link">
                          <ChefHat className="size-4" aria-hidden />
                        </Link>
                      )}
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
                        {i.ref.kind === "recipe" && (
                          <Link href={`/kunde/ernaehrung/rezept/${i.ref.id}`} className="ml-2 inline-flex items-center gap-1 text-xs text-gold hover:underline" data-testid="cook-link-planned">
                            <ChefHat className="size-3.5" aria-hidden />{t("nutriTools.cook.link")}
                          </Link>
                        )}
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

      <section className="flex items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2" aria-label={t("diary.water")} data-testid="water-row">
        <Droplet className="size-6 shrink-0 text-info" aria-hidden />
        <p className="min-w-0 flex-1 text-sm">
          <span className="block font-semibold tabular-nums">{liters(waterMl)} L{waterTarget ? <span className="font-normal text-fg-3"> / {liters(waterTarget)} L</span> : null}</span>
          <span className="block text-xs text-fg-3">{t("diary.water")}</span>
        </p>
        <Button size="sm" variant="ghost" aria-label={t("diary.waterReset")} disabled={pending || waterMl === 0} onClick={() => run(() => setWaterAction(date, Math.max(0, waterMl - 250)))}><Minus className="size-4" aria-hidden /></Button>
        <span className="text-sm tabular-nums text-fg-2">{liters(250)} L</span>
        <Button size="sm" variant="secondary" aria-label={t("diary.waterAdd", { ml: 250 })} disabled={pending} onClick={() => run(() => setWaterAction(date, Math.min(20000, waterMl + 250)))}><Plus className="size-4" aria-hidden /></Button>
      </section>

      <Link href="/kunde/aktivitaeten" className="flex min-h-14 items-center gap-3 rounded-xl border border-line bg-surface px-3 hover:border-gold/60" data-testid="activities-row">
        <Plus className="size-6 shrink-0 text-gold" aria-hidden />
        <span className="flex-1 font-semibold">{t("diary3.activities")}</span>
        <ChevronRight className="size-4 text-fg-3" aria-hidden />
      </Link>

      <button type="button" onClick={() => setSheet(true)} aria-label={t("diary3.addEntry")} data-testid="diary-fab"
        className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-20 flex size-14 items-center justify-center rounded-full bg-gold text-on-gold shadow-lg shadow-black/40 hover:bg-gold-2 lg:bottom-8 lg:right-8">
        <Plus className="size-7" aria-hidden />
      </button>
      <EntrySheet open={sheet} date={date} today={today} onClose={() => setSheet(false)}
        onFood={(slot) => { setSheet(false); setAddSlot(slot); }}
        onWater={() => { setSheet(false); run(() => setWaterAction(date, Math.min(20000, waterMl + 250)), t("diary3.waterAdded")); }} />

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

/**
 * „+“-Menü des Tagebuchs: Lebensmittel (danach Mahlzeit wählen, passend zur Uhrzeit vorausgewählt), Aktivität,
 * Wasser (+250 ml) und Gewicht.
 */
function EntrySheet({ open, date, today, onClose, onFood, onWater }: {
  open: boolean; date: string; today: string; onClose: () => void; onFood: (slot: MealSlot) => void; onWater: () => void;
}) {
  const { t, locale } = useT();
  const ref = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState<"menu" | "meal">("menu");
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) { setStep("menu"); d.showModal(); }
    if (!open && d.open) d.close();
  }, [open]);
  // Vorauswahl: heute die Mahlzeit zur aktuellen Uhrzeit, an anderen Tagen keine
  const current = date === today ? slotForHour(new Date().getHours()) : null;
  const hh = (h: number) => `${String(h % 24).padStart(2, "0")}:00`;
  const row = "flex min-h-14 w-full items-center gap-4 border-b border-line px-2 text-left text-base last:border-0 hover:bg-surface-2";
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="entry-sheet-title" data-testid="entry-sheet"
      className="mb-0 mt-auto max-h-[85dvh] w-full max-w-none rounded-t-2xl border border-line bg-surface p-0 text-fg backdrop:bg-black/70 sm:m-auto sm:w-[min(480px,calc(100vw-1rem))] sm:rounded-2xl">
      <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-line sm:hidden" aria-hidden />
      <div className="flex items-center justify-between gap-2 px-4 pb-2 pt-3">
        {step === "meal"
          ? <button type="button" onClick={() => setStep("menu")} className="min-h-11 text-sm text-gold">{t("diary3.back")}</button>
          : <span className="w-11" />}
        <h2 id="entry-sheet-title" className="font-semibold">{step === "meal" ? t("diary3.chooseMeal") : t("diary3.sheetTitle")}</h2>
        <button type="button" onClick={onClose} className="flex size-11 items-center justify-center rounded-lg hover:bg-surface-2" aria-label={t("common.close")}><X className="size-5" aria-hidden /></button>
      </div>
      <div className="px-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        {step === "menu" ? (
          <>
            <button type="button" className={row} onClick={() => setStep("meal")} data-testid="sheet-food"><Utensils className="size-5 text-gold" aria-hidden />{t("diary3.food")}</button>
            <Link href="/kunde/aktivitaeten" className={row} onClick={onClose}><Footprints className="size-5 text-gold" aria-hidden />{t("diary3.activity")}</Link>
            <button type="button" className={row} onClick={onWater}><Droplet className="size-5 text-gold" aria-hidden />{t("diary3.water")} <span className="text-sm text-fg-3">+{new Intl.NumberFormat(intlTag(locale)).format(0.25)} L</span></button>
            <Link href="/kunde/fortschritt" className={row} onClick={onClose}><Scale className="size-5 text-gold" aria-hidden />{t("diary3.weight")}</Link>
          </>
        ) : (
          <ul data-testid="sheet-meals">
            {DIARY_SLOTS.map((s) => {
              const w = SLOT_WINDOWS[s]!;
              return (
                <li key={s}>
                  <button type="button" className={cn(row, current === s && "text-gold")} onClick={() => onFood(s)} data-testid={`sheet-meal-${s}`}>
                    <span className="flex-1 font-medium">{t(`nutrition.slots.${s}` as MessageKey)}{current === s && <span className="ml-2 text-xs font-normal">· {t("diary3.now")}</span>}</span>
                    <span className="text-sm tabular-nums text-fg-3">{t("diary3.window", { from: hh(w[0]), to: hh(w[1]) })}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </dialog>
  );
}
