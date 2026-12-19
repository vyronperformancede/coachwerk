"use client";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Check, ChefHat, Copy, Eye, EyeOff, Minus, Plus, RotateCcw, Share2, ShoppingBasket, X } from "lucide-react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { Alert } from "@/components/ui/feedback";
import { cn } from "@/components/ui/cn";
import {
  SHOP_MAX_CHECKED, SHOP_MAX_EXTRAS, SHOP_MAX_PEOPLE, buildMealPrep, formatAmount, buildShoppingItems, dayTypeCounts, groupByCategory, periodDates, shoppingListText,
  type ShopItem, type ShopPlanDay, type ShoppingState,
} from "@/lib/nutrition/shopping";
import type { MealSlot } from "@/lib/validation/nutrition";

const DAY_CHOICES = [3, 4, 5, 7, 14];
const noop = () => () => {};

type Save = (s: ShoppingState) => Promise<{ ok: boolean }>;

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Abgelaufener Zeitraum: neu ab heute, Haken und erledigte eigene Artikel weg, offene eigene Artikel bleiben. */
function rollOver(s: ShoppingState, today: string): ShoppingState {
  if (addDays(s.period_start, s.period_days) > today) return s;
  const done = new Set(s.checked);
  return { ...s, period_start: today, checked: [], extras: s.extras.filter((e) => !done.has(`x:${e.id}`)) };
}

export function ShoppingListView({ days, source, diaryRange, initial, today, storageKey, save, pantry = [] }: {
  days: ShopPlanDay[]; source: "plan" | "diary"; diaryRange?: { from: string; to: string };
  initial: ShoppingState | null; today: string; storageKey: string; save: Save;
  /** Namen aus dem Vorrat (klein geschrieben): passende Zeilen bekommen den Hinweis „im Vorrat“. */
  pantry?: string[];
}) {
  const { t, locale } = useT();
  const [state, setState] = useState<ShoppingState>(() => rollOver(initial ?? { period_start: today, period_days: 7, people: 1, checked: [], extras: [] }, today));
  const [tab, setTab] = useState<"list" | "prep">("list");
  const [hideDone, setHideDone] = useState(false);
  const [newItem, setNewItem] = useState("");
  const [status, setStatus] = useState<"idle" | "offline" | "error">("idle");
  const [copied, setCopied] = useState(false);
  const stateRef = useRef(state);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const canShare = useSyncExternalStore(noop, () => typeof navigator.share === "function", () => false);
  const lsKey = `a1-shopping:${storageKey}`;

  const push = useCallback(async (input: ShoppingState) => {
    const s = { ...input, checked: input.checked.slice(-SHOP_MAX_CHECKED) };
    if (typeof navigator !== "undefined" && !navigator.onLine) { setStatus("offline"); return; }
    try {
      const r = await save(s);
      if (r.ok) {
        dirty.current = false;
        localStorage.setItem(lsKey, JSON.stringify({ state: s, pending: false }));
        setStatus("idle");
      } else setStatus("error");
    } catch {
      setStatus(navigator.onLine ? "error" : "offline");
    }
  }, [save, lsKey]);

  // Nicht übertragene Änderungen vom Gerät haben Vorrang (z. B. im Laden ohne Netz abgehakt)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(lsKey);
      const local = raw ? JSON.parse(raw) as { state?: ShoppingState; pending?: boolean } : null;
      if (local?.pending && local.state) {
        const s = rollOver(local.state, today);
        stateRef.current = s;
        // eslint-disable-next-line react-hooks/set-state-in-effect -- einmalige Übernahme des Gerätespeichers nach dem Laden
        setState(s);
        dirty.current = true;
        void push(s);
      }
    } catch { /* kaputter Gerätespeicher: Serverstand gilt */ }
    const online = () => { if (dirty.current) void push(stateRef.current); };
    window.addEventListener("online", online);
    return () => window.removeEventListener("online", online);
  }, [lsKey, today, push]);

  const update = (fn: (s: ShoppingState) => ShoppingState) => {
    const next = fn(stateRef.current);
    stateRef.current = next;
    setState(next);
    dirty.current = true;
    try { localStorage.setItem(lsKey, JSON.stringify({ state: next, pending: true })); } catch { /* voll/gesperrt */ }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void push(stateRef.current), 700);
  };

  const dates = useMemo(() => periodDates(state.period_start, state.period_days), [state.period_start, state.period_days]);
  const counts = useMemo(() => dayTypeCounts(days, dates), [days, dates]);
  const items = useMemo(() => buildShoppingItems(days, counts, state.people), [days, counts, state.people]);
  const prep = useMemo(() => source === "plan" ? buildMealPrep(days, counts, state.people) : [], [source, days, counts, state.people]);
  const groups = useMemo(() => groupByCategory(items), [items]);
  const checked = useMemo(() => new Set(state.checked), [state.checked]);
  const total = items.length + state.extras.length;
  const done = items.filter((i) => checked.has(i.key)).length + state.extras.filter((e) => checked.has(`x:${e.id}`)).length;

  const dateFmt = new Intl.DateTimeFormat(locale, { weekday: "short", day: "2-digit", month: "2-digit", timeZone: "UTC" });
  const fmtDate = (iso: string) => dateFmt.format(new Date(`${iso}T12:00:00Z`));
  const periodLabel = t("shopping.period", { from: fmtDate(dates[0]), to: fmtDate(dates[dates.length - 1]) });

  const toggle = (key: string) => update((s) => ({ ...s, checked: s.checked.includes(key) ? s.checked.filter((k) => k !== key) : [...s.checked, key] }));
  const itemLine = (i: ShopItem) => `${i.name}: ${formatAmount(i.amount, i.unit, locale)}${i.portionHint ? ` (${t("shopping.approx", { count: i.portionHint.count, label: i.portionHint.label })})` : ""}`;

  const shareText = () => shoppingListText([
    ...groups.map((g) => ({ title: t(`shopping.categories.${g.category}`), lines: g.items.filter((i) => !checked.has(i.key)).map(itemLine) })),
    { title: t("shopping.categories.extras"), lines: state.extras.filter((e) => !checked.has(`x:${e.id}`)).map((e) => e.name) },
  ], t("shopping.shareHeading", { from: fmtDate(dates[0]), to: fmtDate(dates[dates.length - 1]) }));

  const share = async () => {
    const text = shareText();
    if (canShare) { await navigator.share({ text }).catch(() => undefined); return; }
    await navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const addExtra = () => {
    const name = newItem.trim().slice(0, 80);
    if (!name || state.extras.length >= SHOP_MAX_EXTRAS) return;
    update((s) => ({ ...s, extras: [...s.extras, { id: crypto.randomUUID(), name }] }));
    setNewItem("");
  };

  const removeExtra = (id: string) => update((s) => ({ ...s, extras: s.extras.filter((x) => x.id !== id), checked: s.checked.filter((k) => k !== `x:${id}`) }));

  // Ganze Wörter mit einfacher Plural-Kürzung vergleichen („Tomaten“ = „Tomate“, aber „Reis“ ≠ „Reiswaffeln“)
  const stem = (w: string) => w.replace(/(en|n|s|e)$/u, "");
  const words = (s: string) => s.toLowerCase().split(/[^\p{L}]+/u).filter((w) => w.length >= 3).map(stem);
  const pantryStems = new Set(pantry.map((p) => words(p)[0]).filter(Boolean));
  const inPantry = (name: string) => words(name).some((w) => pantryStems.has(w));

  const row = (key: string, name: string, amount: string | null, hint: string | null, removeId?: string) => {
    const isDone = checked.has(key);
    if (hideDone && isDone) return null;
    return (
      <li key={key} className="flex items-stretch border-b border-line/50 last:border-b-0">
        <button type="button" role="checkbox" aria-checked={isDone} onClick={() => toggle(key)} data-testid="shop-item"
          className="flex min-h-12 min-w-0 flex-1 items-center gap-3 py-2 text-left">
          <span aria-hidden className={cn("grid size-6 shrink-0 place-items-center rounded-md border-2 transition-colors", isDone ? "border-gold bg-gold text-on-gold" : "border-line")}>
            {isDone && <Check className="size-4" strokeWidth={3} />}
          </span>
          <span className={cn("min-w-0 flex-1", isDone && "text-fg-3 line-through")}>
            <span className="block break-words">{name}{inPantry(name) && <span className="ml-2 inline-block rounded-full border border-success/40 px-1.5 text-[11px] text-success" data-testid="in-pantry">{t("nutriTools.pantry.onList")}</span>}</span>
            {hint && <span className="block text-xs text-fg-3">{hint}</span>}
          </span>
          {amount && <span className={cn("shrink-0 tabular-nums", isDone ? "text-fg-3 line-through" : "text-fg-2")}>{amount}</span>}
        </button>
        {removeId && (
          <button type="button" onClick={() => removeExtra(removeId)} aria-label={t("shopping.remove", { name })} className="grid min-h-12 w-10 shrink-0 place-items-center text-fg-3 hover:text-fg">
            <X className="size-4" aria-hidden />
          </button>
        )}
      </li>
    );
  };

  return (
    <div className="space-y-4">
      {source === "diary" && diaryRange && <Alert tone="info">{t("shopping.fromDiary", { from: fmtDate(diaryRange.from), to: fmtDate(diaryRange.to) })}</Alert>}

      <section className="space-y-3 rounded-xl border border-line bg-surface p-3 sm:p-4" aria-label={t("shopping.days")}>
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-sm">
            <span className="text-fg-3">{t("shopping.start")}</span>
            <Input type="date" value={state.period_start} className="w-40 max-w-full"
              onChange={(e) => { const v = e.target.value; if (/^\d{4}-\d{2}-\d{2}$/.test(v)) update((s) => ({ ...s, period_start: v })); }} />
          </label>
          <div className="grid gap-1 text-sm">
            <span className="text-fg-3">{t("shopping.people")}</span>
            <div className="flex items-center gap-1">
              <Button type="button" variant="secondary" size="sm" className="w-9 px-0" aria-label={t("shopping.lessPeople")} disabled={state.people <= 1}
                onClick={() => update((s) => ({ ...s, people: Math.max(1, s.people - 1) }))}><Minus className="size-4" aria-hidden /></Button>
              <span className="w-8 text-center font-semibold tabular-nums" aria-live="polite" data-testid="shop-people">{state.people}</span>
              <Button type="button" variant="secondary" size="sm" className="w-9 px-0" aria-label={t("shopping.morePeople")} disabled={state.people >= SHOP_MAX_PEOPLE}
                onClick={() => update((s) => ({ ...s, people: Math.min(SHOP_MAX_PEOPLE, s.people + 1) }))}><Plus className="size-4" aria-hidden /></Button>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("shopping.days")}>
          {DAY_CHOICES.map((n) => (
            <button key={n} type="button" aria-pressed={state.period_days === n} onClick={() => update((s) => ({ ...s, period_days: n }))}
              className={cn("min-h-9 rounded-full border px-3 text-sm", state.period_days === n ? "border-gold bg-gold/15 text-fg" : "border-line text-fg-2 hover:border-gold/60")}>
              {t("shopping.daysValue", { n })}
            </button>
          ))}
        </div>
        <p className="text-sm text-fg-2" data-testid="shop-period">{periodLabel}</p>
      </section>

      <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-surface p-1" role="tablist">
        {(["list", "prep"] as const).map((k) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} data-testid={`tab-${k}`}
            className={cn("flex min-h-10 items-center justify-center gap-2 rounded-lg text-sm font-medium", tab === k ? "bg-gold text-on-gold" : "text-fg-2 hover:text-fg")}>
            {k === "list" ? <ShoppingBasket className="size-4" aria-hidden /> : <ChefHat className="size-4" aria-hidden />}
            {t(`shopping.tabs.${k}`)}
          </button>
        ))}
      </div>

      {status !== "idle" && <Alert tone="warning">{t(status === "offline" ? "shopping.offline" : "shopping.saveError")}</Alert>}

      {tab === "list" ? (
        <div className="space-y-4" role="tabpanel">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="font-medium" data-testid="shop-progress">{t("shopping.progress", { done, total })}</span>
              <div className="flex flex-wrap justify-end gap-1">
                <Button type="button" variant="ghost" size="sm" onClick={() => setHideDone((v) => !v)} aria-pressed={hideDone} aria-label={t(hideDone ? "shopping.showDone" : "shopping.hideDone")}>
                  {hideDone ? <Eye className="size-4" aria-hidden /> : <EyeOff className="size-4" aria-hidden />}
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => update((s) => ({ ...s, checked: [] }))} disabled={!done} aria-label={t("shopping.reset")}>
                  <RotateCcw className="size-4" aria-hidden />
                </Button>
                <Button type="button" variant="secondary" size="sm" onClick={share} disabled={!total}>
                  {canShare ? <Share2 className="size-4" aria-hidden /> : copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
                  {canShare ? t("shopping.share") : t("shopping.copy")}
                </Button>
              </div>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden>
              <div className="h-full rounded-full bg-gold transition-all" style={{ width: `${total ? Math.round((done / total) * 100) : 0}%` }} />
            </div>
            {copied && <p className="text-xs text-success" role="status">{t("shopping.copied")}</p>}
            {total > 0 && done === total && <p className="text-sm text-success" role="status">{t("shopping.allDone")}</p>}
          </div>

          {groups.map((g) => (
            <section key={g.category} className="rounded-xl border border-line bg-surface px-3 sm:px-4" data-testid={`shop-group-${g.category}`}>
              <h2 className="pt-3 text-xs font-semibold uppercase tracking-wide text-gold">{t(`shopping.categories.${g.category}`)}</h2>
              <ul>
                {g.items.map((i) => row(i.key, i.name, formatAmount(i.amount, i.unit, locale),
                  i.portionHint ? t("shopping.approx", { count: new Intl.NumberFormat(locale).format(i.portionHint.count), label: i.portionHint.label }) : null))}
              </ul>
            </section>
          ))}

          <section className="rounded-xl border border-line bg-surface px-3 pb-3 sm:px-4">
            <h2 className="pt-3 text-xs font-semibold uppercase tracking-wide text-gold">{t("shopping.categories.extras")}</h2>
            {state.extras.length > 0 && <ul>{state.extras.map((e) => row(`x:${e.id}`, e.name, null, null, e.id))}</ul>}
            <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); addExtra(); }}>
              <Input value={newItem} onChange={(e) => setNewItem(e.target.value)} maxLength={80} placeholder={t("shopping.addPlaceholder")} aria-label={t("shopping.addPlaceholder")} className="min-w-0" />
              <Button type="submit" variant="secondary" disabled={!newItem.trim() || state.extras.length >= SHOP_MAX_EXTRAS} aria-label={t("shopping.add")}>
                <Plus className="size-4" aria-hidden />
              </Button>
            </form>
          </section>
          {source === "plan" && <p className="text-xs text-fg-3">{t("shopping.alternatives")}</p>}
        </div>
      ) : (
        <div className="space-y-3" role="tabpanel">
          {source !== "plan" ? <Alert tone="info">{t("shopping.prep.noPlan")}</Alert> : prep.length === 0 ? <Alert tone="info">{t("shopping.prep.empty")}</Alert> : (
            <>
              <p className="text-sm text-fg-2">{t("shopping.prep.intro")}</p>
              {prep.map((m) => (
                <section key={m.key} className="rounded-xl border border-line bg-surface p-3 sm:p-4" data-testid="prep-meal">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="min-w-0 font-semibold">
                      {m.meal || (m.slot ? t(`nutrition.slots.${m.slot as MealSlot}`) : "")}
                      {m.dayName && <span className="block text-xs font-normal text-fg-3">{m.dayName}</span>}
                    </h2>
                    <span className="shrink-0 rounded-full bg-gold/15 px-2 py-0.5 text-xs font-medium text-gold">
                      {m.boxes === 1 ? t("shopping.prep.oneBox") : t("shopping.prep.boxes", { n: m.boxes })}
                    </span>
                  </div>
                  <ul className="mt-2 text-sm">
                    <li className="flex gap-2 border-b border-line/50 pb-1 text-xs text-fg-3" aria-hidden>
                      <span className="min-w-0 flex-1" />
                      <span className="w-20 shrink-0 text-right">{t("shopping.prep.perBox")}</span>
                      <span className="w-20 shrink-0 text-right">{t("shopping.prep.total")}</span>
                    </li>
                    {m.components.map((c, idx) => {
                      const fmt = (n: number) => c.unit === "serving" ? t("shopping.servings", { n: new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(n) }) : formatAmount(n, c.unit, locale);
                      return (
                        <li key={idx} className="flex gap-2 border-b border-line/50 py-1.5 last:border-b-0">
                          <span className="min-w-0 flex-1 break-words">{c.name}</span>
                          <span className="w-20 shrink-0 text-right tabular-nums text-fg-2"><span className="sr-only">{t("shopping.prep.perBox")}: </span>{fmt(c.perBox)}</span>
                          <span className="w-20 shrink-0 text-right font-medium tabular-nums"><span className="sr-only">{t("shopping.prep.total")}: </span>{fmt(c.total)}</span>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}
