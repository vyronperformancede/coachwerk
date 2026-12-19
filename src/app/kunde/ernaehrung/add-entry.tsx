"use client";

import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import type React from "react";
import { ChevronLeft, Globe, History, Minus, Plus, ScanBarcode, Star, X, Zap } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { cn } from "@/components/ui/cn";
import { initialState } from "@/lib/action-state";
import { isVirtualFood, itemNutrients, type ItemRef } from "@/lib/nutrition/plan";
import { DIARY_SLOTS, type MealSlot } from "@/lib/validation/nutrition";
import type { OffFood } from "@/lib/nutrition/open-food-facts";
import { createBarcodeReader, pickProductCode } from "@/lib/barcode/detector";
import { a1, a1Safe } from "@/lib/native/a1";
import { createOwnFoodAction, loadLogItemAction, loadQuickListsAction, lookupBarcodeAction, resolveBaseFoodClientAction, searchClientItemsAction, searchOffClientAction, type QuickItem } from "./actions";
import type { DiaryLog } from "./diary";
import { addEyeballEntry, useEyeballMode } from "./smart-cards";
import { eyeballError } from "@/lib/nutrition/smart";

type View = "list" | "portion" | "scan" | "own" | "quick";
type Tab = "all" | "recent" | "favorites" | "own" | "meals";
type Unit = "g" | "ml" | "serving";
const TABS: Tab[] = ["all", "recent", "favorites", "own", "meals"];
const MEAL_CHIPS: MealSlot[] = [...DIARY_SLOTS];


const num = (v: string) => Number(v.replace(",", "."));
const fmt = (v: number) => String(Math.round(v * 100) / 100).replace(".", ",");
const itemKey = (i: ItemRef) => `${i.kind}:${i.id}`;
/** „1 EL (10 g)“; Bezeichnungen aus Open Food Facts enthalten die Menge oft schon („1 Schale (50 g)“). */
const portionText = (p: { label: string; g: number }, unit: string, fallback: string) => {
  const label = p.label || fallback;
  return new RegExp(`\\b${fmt(p.g).replace(",", "[.,]")}\\s*${unit}\\b`, "i").test(label) ? label : `${label} (${fmt(p.g)} ${unit})`;
};

/** Gewählte Menge eines Eintrags: Portion (Index) × Anzahl, Gramm/Milliliter oder Rezeptportionen. */
interface Choice { portion: number; count: string }

function choiceFrom(item: ItemRef, last?: { amount: number; unit: Unit; portion_label: string | null }): Choice {
  if (item.kind === "recipe") return { portion: -1, count: String(last?.amount ?? 1) };
  const portions = item.portions ?? [];
  if (last) {
    const m = last.portion_label?.match(/^([\d.,]+) × (.*)$/);
    const idx = m ? portions.findIndex((p) => p.label === m[2]) : -1;
    if (m && idx >= 0) return { portion: idx, count: m[1].replace(".", ",") };
    if (last.unit === "serving" && portions[0]) return { portion: 0, count: fmt(last.amount) };
    return { portion: -1, count: fmt(last.amount) };
  }
  return portions[0] ? { portion: 0, count: "1" } : { portion: -1, count: "100" };
}

/** Menge für den Server: Lebensmittel immer in Gramm/Milliliter, die Portion nur als Anzeige. */
function resolveChoice(item: ItemRef, c: Choice, portionWord: string): { amount: number; unit: Unit; label: string | null; grams: number } | null {
  const n = num(c.count);
  if (!(n > 0)) return null;
  if (item.kind === "recipe") return { amount: n, unit: "serving", label: null, grams: n };
  const p = c.portion >= 0 ? item.portions?.[c.portion] : undefined;
  if (p) { const g = Math.round(n * p.g * 10) / 10; return { amount: g, unit: item.unit, label: `${fmt(n)} × ${p.label || portionWord}`, grams: g }; }
  return { amount: n, unit: item.unit, label: null, grams: n };
}

export interface QuickEntry { slot: MealSlot; name: string; kcal: number; protein_g: number | null; carbs_g: number | null; fat_g: number | null }

export function AddEntryDialog({ open, slot, yesterdaySlots, editLog, onClose, onAdd, onQuick, onCopy, onApplySaved, hideCalories, kcalLeft, favorites, savedMeals, onToggleFavorite }: {
  open: boolean; slot: MealSlot; date: string; yesterday: string; yesterdaySlots: MealSlot[]; editLog: DiaryLog | null;
  hideCalories: boolean; kcalLeft: number | null; favorites: Set<string>; savedMeals: { id: string; name: string }[];
  onClose: () => void; onAdd: (ref: ItemRef, amount: number, unit: Unit, slot: MealSlot, portionLabel: string | null) => void;
  onQuick: (entry: QuickEntry) => void; onCopy: (fromSlot: MealSlot, toSlot: MealSlot) => void; onApplySaved: (id: string, slot: MealSlot) => void;
  onToggleFavorite: (foodId: string, on: boolean) => void;
}) {
  const { t } = useT();
  const ref = useRef<HTMLDialogElement>(null);
  const [view, setView] = useState<View>("list");
  const [tab, setTab] = useState<Tab>("all");
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<ItemRef[]>([]);
  const [offHits, setOffHits] = useState<OffFood[] | null>(null);
  const [lists, setLists] = useState<{ recent: QuickItem[]; favorites: ItemRef[]; own: ItemRef[] } | null>(null);
  const [selected, setSelected] = useState<ItemRef | null>(null);
  const [choice, setChoice] = useState<Choice>({ portion: -1, count: "100" });
  const [mealSlot, setMealSlot] = useState<MealSlot>(slot);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  // Beim Öffnen: Listen laden bzw. den zu bearbeitenden Eintrag öffnen
  useEffect(() => {
    if (!open) return;
    start(async () => {
      try {
        if (editLog) {
          const r = await loadLogItemAction(editLog.id);
          if (!r.ok) { setMsg(r.error); return; }
          const unit: Unit = editLog.unit === "serving" || editLog.unit === "ml" ? editLog.unit : "g";
          setSelected(r.item);
          setChoice(choiceFrom(r.item, { amount: Number(editLog.amount), unit, portion_label: editLog.portion_label }));
          setMealSlot(editLog.slot);
          setView("portion");
        } else {
          setLists(await loadQuickListsAction());
        }
      } catch { setMsg("diary.offline"); }
    });
  }, [open, editLog]);

  useEffect(() => {
    if (!open || view !== "list" || !q.trim()) return;
    const id = setTimeout(() => start(async () => { try { setHits(await searchClientItemsAction(q)); } catch { setMsg("diary.offline"); } }), 200);
    return () => clearTimeout(id);
  }, [q, open, view]);

  const lastFor = (item: ItemRef) => lists?.recent.find((r) => itemKey(r.item) === itemKey(item));

  /** Grunddatenbank-Treffer vor der Verwendung übernehmen. */
  const withResolved = (item: ItemRef, then: (item: ItemRef) => void) => {
    if (isVirtualFood(item)) {
      const key = item.id;
      start(async () => {
        setMsg(null);
        try {
          const r = await resolveBaseFoodClientAction(key);
          if (r.ok) then(r.item); else setMsg(r.error);
        } catch { setMsg("diary.offline"); }
      });
      return;
    }
    then(item);
  };

  const choose = (item: ItemRef) => withResolved(item, (it) => {
    setSelected(it);
    setMsg(null);
    setChoice(choiceFrom(it, lastFor(it)));
    setMealSlot(slot);
    setView("portion");
  });

  const quickAdd = (item: ItemRef) => withResolved(item, (it) => {
    const last = lastFor(it);
    const r = resolveChoice(it, choiceFrom(it, last), t("diary2.portion"));
    if (r) { onAdd(it, r.amount, r.unit, slot, r.label); close(); }
  });

  const reset = () => { setSelected(null); setView("list"); setTab("all"); setQ(""); setHits([]); setMsg(null); setOffHits(null); };
  const close = () => { reset(); onClose(); };
  const lookup = (code: string) => start(async () => {
    setMsg(null);
    const r = await lookupBarcodeAction(code);
    if (r.ok) choose(r.item); else { setMsg(r.error); setView("list"); }
  });

  const term = q.trim();
  const isBarcode = /^[0-9]{6,14}$/.test(term);
  const searchDb = () => {
    if (isBarcode) { lookup(term); return; }
    if (term.length < 2) return;
    start(async () => {
      setMsg(null);
      try {
        const r = await searchOffClientAction(term);
        if (r.ok) setOffHits(r.items); else { setOffHits(null); setMsg(r.error); }
      } catch { setMsg("diary.offline"); }
    });
  };

  const slotName = (s: MealSlot) => t(`nutrition.slots.${s}` as MessageKey);
  const title = editLog ? t("diary2.editEntry", { name: editLog.name }) : t("diary.addTo", { slot: slotName(slot) });

  const listFor = (): ItemRef[] => {
    if (term) return hits;
    if (!lists) return [];
    if (tab === "recent") return lists.recent.map((r) => r.item);
    if (tab === "favorites") return lists.favorites;
    if (tab === "own") return lists.own;
    // „Alle“ ohne Suchbegriff: Favoriten zuerst, dann zuletzt verwendet
    const seen = new Set<string>();
    return [...lists.favorites, ...lists.recent.map((r) => r.item)].filter((i) => (seen.has(itemKey(i)) ? false : (seen.add(itemKey(i)), true))).slice(0, 30);
  };
  const items = listFor();
  const emptyText = term ? (offHits === null ? t("diary.noOwnFoods") : null)
    : tab === "recent" || tab === "all" ? t("diary2.noRecent") : tab === "favorites" ? t("diary2.noFavorites") : tab === "own" ? t("diary2.noOwn") : null;

  const subline = (h: ItemRef) => {
    if (h.kind === "recipe") return `${t("nutrition.editor.recipeBadge")} · ${h.perServing.kcal ?? "?"} kcal / ${t("nutrition.serving")}`;
    const last = !term ? lastFor(h) : undefined;
    const base = `${h.brand ? `${h.brand} · ` : ""}${h.per100.kcal ?? "?"} kcal / 100 ${h.unit}`;
    if (last) return `${base} · ${last.portion_label ?? `${fmt(last.amount)} ${last.unit === "serving" ? t("nutrition.serving") : last.unit}`}`;
    const p = h.portions?.[0];
    return p ? `${base} · ${portionText(p, h.unit, t("diary2.portion"))}` : base;
  };

  return (
    <dialog ref={ref} onClose={close} aria-labelledby="add-entry-title"
      className="m-auto max-h-[92dvh] w-[min(560px,calc(100vw-1rem))] rounded-xl border border-line bg-surface p-0 text-fg backdrop:bg-black/70">
      <div className="flex items-center justify-between gap-2 border-b border-line p-4">
        <h2 id="add-entry-title" className="min-w-0 truncate font-semibold">{title}</h2>
        <button type="button" onClick={close} className="flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-surface-2" aria-label={t("common.close")}><X className="size-5" aria-hidden /></button>
      </div>
      {msg && <div className="px-4 pt-3"><Alert tone="warning">{t(msg as MessageKey)}</Alert></div>}

      {view === "portion" && selected ? (
        <PortionView item={selected} choice={choice} setChoice={setChoice} mealSlot={mealSlot} setMealSlot={setMealSlot}
          hideCalories={hideCalories} kcalLeft={kcalLeft} favorites={favorites} onToggleFavorite={onToggleFavorite}
          submitLabel={editLog ? t("diary2.saveChange") : t("diary.addTo", { slot: slotName(mealSlot) })}
          onBack={editLog ? undefined : () => { setSelected(null); setView("list"); }}
          onSubmit={() => { const r = resolveChoice(selected, choice, t("diary2.portion")); if (r) { onAdd(selected, r.amount, r.unit, mealSlot, r.label); close(); } }} />
      ) : view === "scan" ? (
        <div className="space-y-3 p-4">
          <Button variant="ghost" size="sm" onClick={() => setView("list")}><ChevronLeft className="size-4" aria-hidden />{t("common.back")}</Button>
          {open && <Scanner onCode={lookup} pending={pending} />}
        </div>
      ) : view === "own" ? (
        <div className="space-y-3 p-4">
          <Button variant="ghost" size="sm" onClick={() => setView("list")}><ChevronLeft className="size-4" aria-hidden />{t("common.back")}</Button>
          <OwnFoodForm onCreated={() => { setView("list"); setMsg("nutrition.foodSaved"); start(async () => setLists(await loadQuickListsAction())); setTab("own"); }} />
        </div>
      ) : view === "quick" ? (
        <QuickForm slot={slot} onBack={() => setView("list")} onSubmit={(e) => { onQuick(e); close(); }} />
      ) : (
        <div className="space-y-3 p-4">
          <form role="search" className="flex gap-2" onSubmit={(e) => { e.preventDefault(); searchDb(); }}>
            <label className="sr-only" htmlFor="diary-q">{t("diary.search")}</label>
            <Input id="diary-q" type="search" enterKeyHint="search" autoFocus value={q} onChange={(e) => { setQ(e.target.value); setOffHits(null); if (!e.target.value.trim()) setHits([]); }} placeholder={t("diary.search")} />
            <Button type="button" variant="secondary" aria-label={t("diary.scan")} onClick={() => { setMsg(null); setView("scan"); }}><ScanBarcode className="size-5" aria-hidden /></Button>
          </form>
          {!term && (
            <div className="grid grid-cols-5" role="tablist">
              {TABS.map((k) => (
                <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                  className={cn("min-h-11 min-w-0 truncate border-b-2 px-0.5 text-[13px]", tab === k ? "border-gold text-fg" : "border-transparent text-fg-3")}>
                  {t(`diary2.tab${k === "all" ? "All" : k === "recent" ? "Recent" : k === "favorites" ? "Favorites" : k === "own" ? "Own" : "Meals"}` as MessageKey)}
                </button>
              ))}
            </div>
          )}
          {tab === "meals" && !term ? (
            <ul className="max-h-[50vh] divide-y divide-line overflow-y-auto">
              {savedMeals.length === 0 && <li className="p-3 text-sm text-fg-3">{t("diary2.noMeals")}</li>}
              {savedMeals.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-2 py-2 pl-3 text-sm">
                  <span>{m.name}</span>
                  <Button size="sm" variant="secondary" onClick={() => { onApplySaved(m.id, slot); close(); }}>{t("diary.useSavedMeal")}</Button>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="max-h-[50vh] overflow-y-auto" aria-busy={pending}>
              {!pending && items.length === 0 && emptyText && <li className="p-3 text-sm text-fg-3">{emptyText}</li>}
              {items.map((h, i) => (
                <li key={itemKey(h)}>
                  {term && h.kind === "food" && h.base_id && !(items[i - 1]?.kind === "food" && (items[i - 1] as typeof h).base_id) && (
                    <p className="px-3 pb-1 pt-3 text-xs font-medium uppercase tracking-wide text-fg-3">{t("nutrition.baseSection")}</p>
                  )}
                  {term && h.kind === "food" && h.brand_barcode && !(items[i - 1]?.kind === "food" && (items[i - 1] as typeof h).brand_barcode) && (
                    <p className="px-3 pb-1 pt-3 text-xs font-medium uppercase tracking-wide text-fg-3">{t("nutrition.brandSection")}</p>
                  )}
                  <div className="flex items-center gap-1 rounded-lg hover:bg-surface-2">
                    <button type="button" onClick={() => choose(h)} disabled={pending} className="flex min-h-12 min-w-0 flex-1 items-center gap-2 px-3 py-1 text-left">
                      <span className="min-w-0">
                        <span className="block text-sm">{h.name}{h.kind === "food" && favorites.has(h.id) && <Star className="ml-1 inline size-3.5 fill-gold text-gold" aria-label={t("diary.favorites")} />}</span>
                        <span className="block text-xs text-fg-3">{subline(h)}</span>
                      </span>
                    </button>
                    <button type="button" onClick={() => quickAdd(h)} disabled={pending} aria-label={t("diary2.addDirect", { name: h.name })}
                      className="flex size-11 shrink-0 items-center justify-center">
                      <span className="flex size-8 items-center justify-center rounded-full bg-gold text-on-gold"><Plus className="size-4" aria-hidden /></span>
                    </button>
                  </div>
                </li>
              ))}
              {offHits !== null && <li className="px-3 pb-1 pt-3 text-xs font-medium uppercase tracking-wide text-fg-3">{t("diary.dbResults")}</li>}
              {offHits !== null && offHits.length === 0 && <li className="p-3 text-sm text-fg-3">{t("diary.dbNoResults")}</li>}
              {offHits?.map((f) => (
                <li key={`off-${f.barcode}`}>
                  <button type="button" disabled={pending} onClick={() => lookup(f.barcode)} className="flex min-h-12 w-full items-center justify-between gap-2 rounded-lg px-3 text-left hover:bg-surface-2 disabled:opacity-60">
                    <span>
                      <span className="block text-sm">{f.name}</span>
                      <span className="block text-xs text-fg-3">{`${f.brand ? `${f.brand} · ` : ""}${f.kcal ?? "?"} kcal / 100 ${f.unit}`}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {(isBarcode || term.length >= 2) && offHits === null && (
            <Button type="button" variant={hits.length === 0 ? "primary" : "secondary"} className="w-full" loading={pending} onClick={searchDb}>
              {isBarcode ? <ScanBarcode className="size-4" aria-hidden /> : <Globe className="size-4" aria-hidden />}
              {isBarcode ? t("diary.barcodeLookup") : t("diary.searchDb")}
            </Button>
          )}
          {offHits !== null && <p className="text-xs text-fg-3">{t("nutrition.offAttribution")}</p>}
          {!term && tab !== "meals" && (
            <div className="space-y-2 border-t border-line pt-3">
              <p className="text-xs font-medium uppercase tracking-wide text-fg-3">{t("diary2.quick")}</p>
              <div className="flex flex-wrap gap-2">
                <Chip onClick={() => setView("quick")}><Zap className="size-4" aria-hidden />{t("diary2.quickKcal")}</Chip>
                <Chip onClick={() => setView("own")}><Plus className="size-4" aria-hidden />{t("diary.ownFood")}</Chip>
                {yesterdaySlots.includes(slot) && <Chip onClick={() => { onCopy(slot, slot); close(); }}><History className="size-4" aria-hidden />{t("diary2.copyFrom", { slot: slotName(slot) })}</Chip>}
              </div>
              <p className="text-xs text-fg-3">{t("diary2.oneTapHint")}</p>
            </div>
          )}
        </div>
      )}
    </dialog>
  );
}

function Chip({ children, active, onClick, ...rest }: { children: React.ReactNode; active?: boolean; onClick: () => void } & React.AriaAttributes) {
  return (
    <button type="button" onClick={onClick} {...rest}
      className={cn("inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-sm", active ? "border-gold bg-gold/10 text-fg" : "border-line text-fg-2 hover:border-gold/60")}>
      {children}
    </button>
  );
}

function PortionView({ item, choice, setChoice, mealSlot, setMealSlot, hideCalories, kcalLeft, favorites, onToggleFavorite, submitLabel, onBack, onSubmit }: {
  item: ItemRef; choice: Choice; setChoice: (c: Choice) => void; mealSlot: MealSlot; setMealSlot: (s: MealSlot) => void;
  hideCalories: boolean; kcalLeft: number | null; favorites: Set<string>; onToggleFavorite: (id: string, on: boolean) => void;
  submitLabel: string; onBack?: () => void; onSubmit: () => void;
}) {
  const { t } = useT();
  const portions = item.kind === "food" ? (item.portions ?? []) : [];
  const unitWord = item.kind === "food" ? (item.unit === "ml" ? t("diary2.milliliters") : t("diary2.grams")) : t("nutrition.serving");
  const r = resolveChoice(item, choice, t("diary2.portion"));
  const n = r ? itemNutrients(item, r.grams) : null;
  const step = choice.portion >= 0 || item.kind === "recipe" ? 1 : 10;
  const bump = (d: number) => { const v = Math.max(0, (num(choice.count) || 0) + d); setChoice({ ...choice, count: fmt(v) }); };
  const source = item.kind === "recipe" ? t("diary2.sourceRecipe") : item.source === "bls" ? t("diary2.sourceBls") : item.source === "open_food_facts" ? t("diary2.sourceOff") : t("diary2.sourceOwn");
  const after = kcalLeft !== null && n?.kcal != null ? Math.round(kcalLeft - n.kcal) : null;
  const macroKcal = n ? [(n.protein_g ?? 0) * 4, (n.carbs_g ?? 0) * 4, (n.fat_g ?? 0) * 9] : [0, 0, 0];
  // Augenmaß-Training (N10): Kalorien erst nach der eigenen Schätzung zeigen
  const [eyeball] = useEyeballMode();
  const [guess, setGuess] = useState("");
  const [shown, setShown] = useState<{ guess: number; actual: number } | null>(null);
  const hideKcal = eyeball && !hideCalories && !shown && n?.kcal != null;
  const reveal = () => {
    const g = num(guess);
    if (!n?.kcal || !(g > 0)) return;
    const e = { at: new Date().toISOString(), guess: Math.round(g), actual: Math.round(n.kcal) };
    setShown(e);
    addEyeballEntry(e);
  };
  const sum = macroKcal.reduce((a, b) => a + b, 0);

  return (
    <form className="space-y-4 p-4" onSubmit={(e) => { e.preventDefault(); if (r) onSubmit(); }}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          {onBack && <Button variant="ghost" size="sm" className="-ml-2 mb-1" onClick={onBack}><ChevronLeft className="size-4" aria-hidden />{t("common.back")}</Button>}
          <p className="text-lg font-semibold">{item.name}{item.kind === "food" && item.brand ? <span className="font-normal text-fg-3"> · {item.brand}</span> : null}</p>
          <p className="text-xs text-fg-3">{source}</p>
        </div>
        {item.kind === "food" && (
          <button type="button" className="flex size-11 shrink-0 items-center justify-center" aria-pressed={favorites.has(item.id)}
            aria-label={favorites.has(item.id) ? t("diary.removeFavorite") : t("diary.addFavorite")}
            onClick={() => onToggleFavorite(item.id, !favorites.has(item.id))}>
            <Star className={cn("size-5", favorites.has(item.id) ? "fill-gold text-gold" : "text-fg-3")} aria-hidden />
          </button>
        )}
      </div>

      {item.kind === "food" && (
        <fieldset className="space-y-2">
          <legend className="mb-2 text-xs font-medium uppercase tracking-wide text-fg-3">{t("diary2.portion")}</legend>
          <div className="flex flex-wrap gap-2">
            {portions.map((p, i) => (
              <Chip key={i} active={choice.portion === i} aria-pressed={choice.portion === i}
                onClick={() => setChoice({ portion: i, count: choice.portion >= 0 ? choice.count : "1" })}>
                {portionText(p, item.unit, t("diary2.portion"))}
              </Chip>
            ))}
            <Chip active={choice.portion < 0} aria-pressed={choice.portion < 0}
              onClick={() => setChoice({ portion: -1, count: choice.portion >= 0 && r ? fmt(r.grams) : choice.count })}>{unitWord}</Chip>
          </div>
        </fieldset>
      )}

      <div className="flex items-center gap-3">
        <div className="flex flex-1 items-center rounded-lg border border-line">
          <button type="button" className="flex size-12 items-center justify-center text-gold" aria-label={t("diary2.decrease")} onClick={() => bump(-step)}><Minus className="size-5" aria-hidden /></button>
          <label className="flex-1">
            <span className="sr-only">{t("nutrition.amount")}</span>
            <input inputMode="decimal" aria-label={t("nutrition.amount")} value={choice.count} required autoFocus
              onChange={(e) => setChoice({ ...choice, count: e.target.value })}
              className="h-12 w-full bg-transparent text-center text-xl font-semibold tabular-nums outline-none" />
          </label>
          <button type="button" className="flex size-12 items-center justify-center text-gold" aria-label={t("diary2.increase")} onClick={() => bump(step)}><Plus className="size-5" aria-hidden /></button>
        </div>
        <span className="w-28 text-sm text-fg-2 tabular-nums">
          {item.kind === "food" ? (choice.portion >= 0 && r ? `= ${fmt(r.grams)} ${item.unit}` : item.unit) : `× ${t("nutrition.serving")}`}
        </span>
      </div>

      <fieldset>
        <legend className="mb-2 text-xs font-medium uppercase tracking-wide text-fg-3">{t("diary2.meal")}</legend>
        <div className="flex flex-wrap gap-2">
          {(MEAL_CHIPS.includes(mealSlot) ? MEAL_CHIPS : [...MEAL_CHIPS, mealSlot]).map((s) => (
            <Chip key={s} active={mealSlot === s} aria-pressed={mealSlot === s} onClick={() => setMealSlot(s)}>{t(`nutrition.slots.${s}` as MessageKey)}</Chip>
          ))}
        </div>
      </fieldset>

      {n && (
        <div className="flex items-center gap-4 rounded-lg border border-line bg-bg-2/40 p-3">
          <svg viewBox="0 0 42 42" className="size-20 shrink-0 -rotate-90" aria-hidden>
            <circle cx="21" cy="21" r="15.9" fill="none" strokeWidth="6" className="stroke-surface-2" />
            {sum > 0 && macroKcal.map((v, i) => {
              const off = macroKcal.slice(0, i).reduce((a, b) => a + b, 0) / sum * 100;
              return <circle key={i} cx="21" cy="21" r="15.9" fill="none" strokeWidth="6" strokeDasharray={`${(v / sum) * 100} ${100 - (v / sum) * 100}`} strokeDashoffset={-off}
                className={i === 0 ? "stroke-gold" : i === 1 ? "stroke-gold-dark" : "stroke-gold-light"} />;
            })}
          </svg>
          <dl className="min-w-0 flex-1 space-y-0.5 text-sm" data-testid="portion-nutrients">
            {hideKcal ? (
              <div className="space-y-1.5 pb-1" data-testid="eyeball-guess">
                <dt className="text-xs text-gold">{t("smart.nutrition.eyeball.hidden")}</dt>
                <dd className="flex gap-2">
                  <input inputMode="numeric" aria-label={t("smart.nutrition.eyeball.guess")} placeholder="kcal" value={guess}
                    onChange={(e) => setGuess(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); reveal(); } }}
                    className="h-11 min-w-0 flex-1 rounded-lg border border-line bg-bg px-3 tabular-nums outline-none focus:border-gold" />
                  <Button type="button" size="sm" variant="secondary" className="h-11" disabled={!(num(guess) > 0)} onClick={reveal}>{t("smart.nutrition.eyeball.reveal")}</Button>
                </dd>
              </div>
            ) : !hideCalories && <div className="flex justify-between"><dt className="text-fg-3">{t("nutrition.kcal")}</dt><dd className="font-semibold tabular-nums">{n.kcal ?? t("nutrition.unknown")} kcal</dd></div>}
            {shown && (() => {
              const pct = Math.round(eyeballError(shown));
              const diff = shown.guess - shown.actual;
              return <dd className="pb-1 text-xs text-gold" data-testid="eyeball-result">{pct <= 10
                ? t("smart.nutrition.eyeball.hit", { actual: shown.actual, pct })
                : t("smart.nutrition.eyeball.result", { actual: shown.actual, pct, diff: `${diff > 0 ? "+" : "−"}${Math.abs(diff)} kcal` })}</dd>;
            })()}
            <div className="flex justify-between"><dt className="text-fg-3">{t("nutrition.protein")}</dt><dd className="tabular-nums">{n.protein_g ?? "?"} g</dd></div>
            <div className="flex justify-between"><dt className="text-fg-3">{t("nutrition.carbs")}</dt><dd className="tabular-nums">{n.carbs_g ?? "?"} g</dd></div>
            <div className="flex justify-between"><dt className="text-fg-3">{t("nutrition.fat")}</dt><dd className="tabular-nums">{n.fat_g ?? "?"} g</dd></div>
            {n.fiber_g != null && <div className="flex justify-between"><dt className="text-fg-3">{t("nutrition.fiber")}</dt><dd className="tabular-nums">{n.fiber_g} g</dd></div>}
            {!hideCalories && !hideKcal && after !== null && <dd className="pt-1 text-xs text-fg-3">{after >= 0 ? t("diary2.leftAfter", { kcal: after }) : t("diary2.overAfter", { kcal: -after })}</dd>}
          </dl>
        </div>
      )}

      {item.kind === "food" && (
        <details className="text-sm">
          <summary className="cursor-pointer text-fg-3">{t("diary2.per100", { unit: item.unit })}</summary>
          <dl className="mt-2 space-y-0.5">
            {!hideCalories && !hideKcal && <div className="flex justify-between"><dt className="text-fg-3">{t("nutrition.kcal")}</dt><dd className="tabular-nums">{item.per100.kcal ?? "?"}</dd></div>}
            <div className="flex justify-between"><dt className="text-fg-3">{t("nutrition.protein")}</dt><dd className="tabular-nums">{item.per100.protein_g ?? "?"} g</dd></div>
            <div className="flex justify-between"><dt className="text-fg-3">{t("nutrition.carbs")}</dt><dd className="tabular-nums">{item.per100.carbs_g ?? "?"} g</dd></div>
            <div className="flex justify-between"><dt className="text-fg-3">{t("nutrition.fat")}</dt><dd className="tabular-nums">{item.per100.fat_g ?? "?"} g</dd></div>
          </dl>
        </details>
      )}
      {item.kind === "food" && (item.source === "open_food_facts" || item.source === "bls") && <p className="text-xs text-fg-3">{t("nutrition.offAttribution")}</p>}
      <div className="sticky bottom-0 -mx-4 -mb-4 border-t border-line bg-surface p-4">
        <Button type="submit" className="w-full" disabled={!r}>{submitLabel}</Button>
      </div>
    </form>
  );
}

function QuickForm({ slot, onBack, onSubmit }: { slot: MealSlot; onBack: () => void; onSubmit: (e: QuickEntry) => void }) {
  const { t } = useT();
  const [v, setV] = useState({ name: "", kcal: "", protein_g: "", carbs_g: "", fat_g: "" });
  const opt = (x: string) => (x.trim() === "" ? null : num(x));
  const kcal = num(v.kcal);
  const valid = v.kcal.trim() !== "" && kcal >= 0 && kcal <= 20000 && [v.protein_g, v.carbs_g, v.fat_g].every((x) => x.trim() === "" || num(x) >= 0);
  const field = (k: keyof typeof v, label: string, required = false) => (
    <label className="space-y-1 text-sm"><span>{label}</span>
      <Input inputMode="decimal" value={v[k]} required={required} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></label>
  );
  return (
    <form className="space-y-3 p-4" onSubmit={(e) => { e.preventDefault(); if (valid) onSubmit({ slot, name: v.name.trim() || t("diary2.quickName"), kcal, protein_g: opt(v.protein_g), carbs_g: opt(v.carbs_g), fat_g: opt(v.fat_g) }); }}>
      <Button variant="ghost" size="sm" className="-ml-2" onClick={onBack}><ChevronLeft className="size-4" aria-hidden />{t("common.back")}</Button>
      <label className="block space-y-1 text-sm"><span>{t("diary2.quickNameLabel")}</span>
        <Input value={v.name} maxLength={160} placeholder={t("diary2.quickName")} onChange={(e) => setV({ ...v, name: e.target.value })} /></label>
      <div className="grid grid-cols-2 gap-3">
        {field("kcal", t("diary2.kcalGoal"), true)}{field("protein_g", t("diary2.proteinGoal"))}{field("carbs_g", t("diary2.carbsGoal"))}{field("fat_g", t("diary2.fatGoal"))}
      </div>
      <Button type="submit" className="w-full" disabled={!valid}>{t("diary.add")}</Button>
    </form>
  );
}

type CameraState = "starting" | "on" | "denied" | "unsupported" | "cancelled";

export function Scanner({ onCode, pending }: { onCode: (code: string) => void; pending: boolean }) {
  const { t } = useT();
  const video = useRef<HTMLVideoElement>(null);
  const [camera, setCamera] = useState<CameraState>("starting");
  const [manual, setManual] = useState("");
  // Aktuellen Callback merken, damit die Kamera nicht bei jedem Rendern neu startet
  const onCodeRef = useRef(onCode);
  useEffect(() => { onCodeRef.current = onCode; }, [onCode]);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let stop = false;
    (async () => {
      // iPhone-App: nativer Scanner (VisionKit), schneller und ohne Kamerafreigabe im Browser
      if (a1()) {
        const r = await a1Safe((p) => p.scanBarcode({ symbologies: ["ean13", "ean8", "upce"] }));
        if (stop) return;
        if (r?.code) { onCodeRef.current(r.code); return; }
        if (r?.cancelled) { setCamera("cancelled"); return; }
      }
      if (!navigator.mediaDevices?.getUserMedia) { setCamera("unsupported"); return; }
      // Leser parallel zur Kamerafreigabe laden (nativ oder ZXing-WebAssembly, z. B. auf dem iPhone)
      const readerPromise = createBarcodeReader(["ean_13", "ean_8", "upc_a", "upc_e"]);
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      } catch {
        if (!stop) setCamera("denied");
        return;
      }
      if (stop || !video.current) { stream.getTracks().forEach((tr) => tr.stop()); return; }
      video.current.srcObject = stream;
      try { await video.current.play(); } catch { /* iOS startet nach Nutzergeste; playsInline + muted gesetzt */ }
      const reader = await readerPromise;
      if (stop) return;
      if (!reader) { setCamera("unsupported"); stream.getTracks().forEach((tr) => tr.stop()); return; }
      setCamera("on");
      while (!stop) {
        const v = video.current;
        if (v && v.readyState >= 2) {
          const code = pickProductCode(await reader.detect(v).catch(() => []));
          if (code) { navigator.vibrate?.(60); onCodeRef.current(code); break; }
        }
        await new Promise((r) => setTimeout(r, 250));
      }
    })();
    return () => { stop = true; stream?.getTracks().forEach((tr) => tr.stop()); };
  }, []);

  return (
    <div className="space-y-3">
      {camera === "starting" || camera === "on" ? (
        <>
          <div className="relative overflow-hidden rounded-lg bg-black">
            <video ref={video} className="aspect-video w-full object-cover" muted playsInline autoPlay aria-label={t("diary.scanHint")} data-testid="scanner-video" />
            <div aria-hidden className="pointer-events-none absolute inset-x-[12%] top-1/2 h-[38%] -translate-y-1/2 rounded-md border-2 border-gold/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
          </div>
          <p className="flex items-center gap-2 text-sm text-fg-3" role="status">
            <ScanBarcode className="size-4" aria-hidden />{camera === "starting" ? t("diary2.scanStarting") : t("diary.scanHint")}
          </p>
        </>
      ) : camera === "cancelled" ? null : <Alert tone="info">{camera === "denied" ? t("diary2.scanDenied") : t("diary.scanUnsupported")}</Alert>}
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (/^[0-9]{6,14}$/.test(manual)) onCode(manual); }}>
        <label className="sr-only" htmlFor="manual-barcode">{t("nutrition.barcode")}</label>
        <Input id="manual-barcode" inputMode="numeric" pattern="[0-9]{6,14}" value={manual} onChange={(e) => setManual(e.target.value.replace(/\D/g, ""))} placeholder={t("nutrition.barcode")} />
        <Button type="submit" variant="secondary" loading={pending}>{t("diary.barcodeLookup")}</Button>
      </form>
    </div>
  );
}

function OwnFoodForm({ onCreated }: { onCreated: () => void }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(createOwnFoodAction, initialState);
  const keep = useKeepForm(action, state);
  useEffect(() => { if (state.ok) onCreated(); }, [state, onCreated]);
  const n = (k: string, label: string) => <Field label={label}>{(p) => <Input {...p} name={k} inputMode="decimal" placeholder={t("nutrition.unknown")} defaultValue={state.data?.[k]} />}</Field>;
  return (
    <form {...keep} className="space-y-3">
      <FormError error={state.error} />
      <Field label={t("training.name")}>{(p) => <Input {...p} name="name" required maxLength={160} defaultValue={state.data?.name} />}</Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("nutrition.unit")}>{(p) => <Select {...p} name="unit" defaultValue="g"><option value="g">g</option><option value="ml">ml</option></Select>}</Field>
        {n("serving_size", t("nutrition.servingSize"))}
      </div>
      <p className="text-xs text-fg-3">{t("nutrition.per100", { unit: "g/ml" })} · {t("nutrition.nutrientsHint")}</p>
      <div className="grid grid-cols-2 gap-3">
        {n("kcal", t("nutrition.kcal"))}{n("protein_g", `${t("nutrition.protein")} (g)`)}{n("carbs_g", `${t("nutrition.carbs")} (g)`)}{n("fat_g", `${t("nutrition.fat")} (g)`)}
      </div>
      <Button type="submit" loading={pending} className="w-full">{t("common.save")}</Button>
    </form>
  );
}
