"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Globe, Plus, ScanBarcode, Star, X } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { cn } from "@/components/ui/cn";
import { initialState } from "@/lib/action-state";
import { itemNutrients, type ItemRef } from "@/lib/nutrition/plan";
import type { MealSlot } from "@/lib/validation/nutrition";
import type { OffFood } from "@/lib/nutrition/open-food-facts";
import { createOwnFoodAction, lookupBarcodeAction, resolveBaseFoodClientAction, searchClientItemsAction, searchOffClientAction } from "./actions";

type Mode = "search" | "scan" | "own";

interface BarcodeDetectorLike { detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]> }
declare global { interface Window { BarcodeDetector?: new (opts?: { formats?: string[] }) => BarcodeDetectorLike } }

export function AddEntryDialog({ open, slot, onClose, onAdd, hideCalories, favorites, onToggleFavorite }: {
  open: boolean; slot: MealSlot; date: string; hideCalories: boolean; favorites: Set<string>;
  onClose: () => void; onAdd: (ref: ItemRef, amount: number, unit: "g" | "ml" | "serving") => void;
  onToggleFavorite: (foodId: string, on: boolean) => void;
}) {
  const { t } = useT();
  const ref = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<Mode>("search");
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<ItemRef[]>([]);
  const [offHits, setOffHits] = useState<OffFood[] | null>(null);
  const [selected, setSelected] = useState<ItemRef | null>(null);
  const [amount, setAmount] = useState("100");
  const [unit, setUnit] = useState<"g" | "ml" | "serving">("g");
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  useEffect(() => {
    if (!open || mode !== "search" || selected) return;
    const id = setTimeout(() => start(async () => { try { setHits(await searchClientItemsAction(q)); } catch { setMsg("diary.offline"); } }), 250);
    return () => clearTimeout(id);
  }, [q, open, mode, selected]);

  const choose = (item: ItemRef) => {
    if (item.kind === "food" && item.base_id) {
      const baseId = item.base_id;
      start(async () => {
        setMsg(null);
        try {
          const r = await resolveBaseFoodClientAction(baseId);
          if (r.ok) choose(r.item); else setMsg(r.error);
        } catch { setMsg("diary.offline"); }
      });
      return;
    }
    setSelected(item);
    setMsg(null);
    if (item.kind === "recipe") { setUnit("serving"); setAmount("1"); }
    else { setUnit(item.unit); setAmount(String(item.serving_size ?? 100)); }
  };

  const reset = () => { setSelected(null); setMode("search"); setQ(""); setMsg(null); setOffHits(null); };
  const close = () => { reset(); onClose(); };
  const lookup = (code: string) => start(async () => {
    setMsg(null);
    const r = await lookupBarcodeAction(code);
    if (r.ok) choose(r.item); else setMsg(r.error);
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

  const amountNum = Number(amount.replace(",", "."));
  const grams = selected?.kind === "food" ? (unit === "serving" ? (selected.serving_size ?? 0) * amountNum : amountNum) : amountNum;
  const preview = selected && amountNum > 0 ? itemNutrients(selected, grams) : null;

  return (
    <dialog ref={ref} onClose={close} aria-labelledby="add-entry-title"
      className="m-auto w-[min(560px,calc(100vw-1rem))] rounded-xl border border-line bg-surface p-0 text-fg backdrop:bg-black/70">
      <div className="flex items-center justify-between border-b border-line p-4">
        <h2 id="add-entry-title" className="font-semibold">{t("diary.addTo", { slot: t(`nutrition.slots.${slot}` as MessageKey) })}</h2>
        <button type="button" onClick={close} className="flex size-11 items-center justify-center rounded-lg hover:bg-surface-2" aria-label={t("common.close")}><X className="size-5" aria-hidden /></button>
      </div>

      {selected ? (
        <form className="space-y-4 p-4" onSubmit={(e) => { e.preventDefault(); if (amountNum > 0) { onAdd(selected, amountNum, unit); close(); } }}>
          <div className="flex items-start justify-between gap-2">
            <p className="font-medium">{selected.name}{selected.kind === "food" && selected.brand ? <span className="text-fg-3"> · {selected.brand}</span> : null}</p>
            {selected.kind === "food" && (
              <button type="button" className="flex size-11 items-center justify-center" aria-pressed={favorites.has(selected.id)}
                aria-label={favorites.has(selected.id) ? t("diary.removeFavorite") : t("diary.addFavorite")}
                onClick={() => onToggleFavorite(selected.id, !favorites.has(selected.id))}>
                <Star className={cn("size-5", favorites.has(selected.id) ? "fill-gold text-gold" : "text-fg-3")} aria-hidden />
              </button>
            )}
          </div>
          <div className="grid grid-cols-[1fr_140px] gap-2">
            <label className="space-y-1 text-sm"><span>{t("nutrition.amount")}</span>
              <Input inputMode="decimal" autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} required /></label>
            <label className="space-y-1 text-sm"><span>{t("nutrition.unit")}</span>
              <Select value={unit} onChange={(e) => setUnit(e.target.value as typeof unit)}>
                {selected.kind === "food" ? (
                  <>
                    <option value={selected.unit}>{selected.unit}</option>
                    {selected.serving_size && <option value="serving">{t("nutrition.serving")} ({selected.serving_size} {selected.unit})</option>}
                  </>
                ) : <option value="serving">{t("nutrition.serving")}</option>}
              </Select></label>
          </div>
          {preview && (
            <p className="text-sm tabular-nums text-fg-2">
              {!hideCalories && `${preview.kcal ?? t("nutrition.unknown")} kcal · `}P {preview.protein_g ?? "?"} g · KH {preview.carbs_g ?? "?"} g · F {preview.fat_g ?? "?"} g
            </p>
          )}
          {selected.kind === "food" && (selected.source === "open_food_facts" || selected.source === "bls") && <p className="text-xs text-fg-3">{t("nutrition.offAttribution")}</p>}
          <div className="flex justify-between gap-2">
            <Button variant="ghost" onClick={() => setSelected(null)}>{t("common.back")}</Button>
            <Button type="submit" disabled={!(amountNum > 0)}>{t("diary.add")}</Button>
          </div>
        </form>
      ) : (
        <div className="space-y-3 p-4">
          <div className="flex gap-1" role="tablist">
            {(["search", "scan", "own"] as const).map((m) => (
              <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setMsg(null); }}
                className={cn("min-h-11 flex-1 rounded-lg border px-2 text-sm", mode === m ? "border-gold text-fg" : "border-line text-fg-3")}>
                {m === "search" ? t("common.search") : m === "scan" ? t("diary.scan") : t("diary.ownFood")}
              </button>
            ))}
          </div>
          {msg && <Alert tone="warning">{t(msg as MessageKey)}</Alert>}
          {mode === "search" && (
            <>
              <form role="search" onSubmit={(e) => { e.preventDefault(); searchDb(); }}>
                <label className="sr-only" htmlFor="diary-q">{t("diary.search")}</label>
                <Input id="diary-q" type="search" enterKeyHint="search" autoFocus value={q} onChange={(e) => { setQ(e.target.value); setOffHits(null); }} placeholder={t("diary.search")} />
              </form>
              {!q && <p className="text-xs text-fg-3">{t("diary.favorites")} · {t("diary.recent")}</p>}
              <ul className="max-h-[50vh] overflow-y-auto" aria-busy={pending}>
                {!pending && hits.length === 0 && !term && <li className="p-3 text-sm text-fg-3">{t("diary.emptyStart")}</li>}
                {!pending && hits.length === 0 && term && offHits === null && <li className="p-3 text-sm text-fg-3">{t("diary.noOwnFoods")}</li>}
                {hits.map((h, i) => (
                  <li key={`${h.kind}-${h.id}`}>
                    {h.kind === "food" && h.base_id && !(hits[i - 1]?.kind === "food" && (hits[i - 1] as typeof h).base_id) && (
                      <p className="px-3 pb-1 pt-3 text-xs font-medium uppercase tracking-wide text-fg-3">{t("nutrition.baseSection")}</p>
                    )}
                    <button type="button" onClick={() => choose(h)} className="flex min-h-12 w-full items-center justify-between gap-2 rounded-lg px-3 text-left hover:bg-surface-2">
                      <span>
                        <span className="block text-sm">{h.name}</span>
                        <span className="block text-xs text-fg-3">
                          {h.kind === "recipe" ? `${t("nutrition.editor.recipeBadge")} · ${h.perServing.kcal ?? "?"} kcal / ${t("nutrition.serving")}`
                            : `${h.brand ? `${h.brand} · ` : ""}${h.per100.kcal ?? "?"} kcal / 100 ${h.unit}`}
                        </span>
                      </span>
                      {h.kind === "food" && favorites.has(h.id) && <Star className="size-4 fill-gold text-gold" aria-label={t("diary.favorites")} />}
                      {h.kind === "food" && h.base_id && (
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-gold text-on-gold" aria-hidden><Plus className="size-4" /></span>
                      )}
                    </button>
                  </li>
                ))}
                {offHits !== null && (
                  <li className="px-3 pb-1 pt-3 text-xs font-medium uppercase tracking-wide text-fg-3">{t("diary.dbResults")}</li>
                )}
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
              {(isBarcode || term.length >= 2) && offHits === null && (
                <Button type="button" variant={hits.length === 0 ? "primary" : "secondary"} className="w-full" loading={pending} onClick={searchDb}>
                  {isBarcode ? <ScanBarcode className="size-4" aria-hidden /> : <Globe className="size-4" aria-hidden />}
                  {isBarcode ? t("diary.barcodeLookup") : t("diary.searchDb")}
                </Button>
              )}
              {offHits !== null && <p className="text-xs text-fg-3">{t("nutrition.offAttribution")}</p>}
            </>
          )}
          {mode === "scan" && open && <Scanner onCode={lookup} pending={pending} />}
          {mode === "own" && <OwnFoodForm onCreated={() => { setMode("search"); setMsg("nutrition.foodSaved"); }} />}
        </div>
      )}
    </dialog>
  );
}

function Scanner({ onCode, pending }: { onCode: (code: string) => void; pending: boolean }) {
  const { t } = useT();
  const video = useRef<HTMLVideoElement>(null);
  const [supported] = useState(() => typeof window !== "undefined" && !!window.BarcodeDetector && !!navigator.mediaDevices?.getUserMedia);
  const [manual, setManual] = useState("");

  useEffect(() => {
    if (!supported) return;
    let stream: MediaStream | null = null;
    let stop = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (!video.current || stop) return;
        video.current.srcObject = stream;
        await video.current.play();
        const detector = new window.BarcodeDetector!({ formats: ["ean_13", "ean_8", "upc_a", "upc_e"] });
        while (!stop) {
          const codes = await detector.detect(video.current).catch(() => []);
          const code = codes.find((c) => /^[0-9]{6,14}$/.test(c.rawValue))?.rawValue;
          if (code) { onCode(code); break; }
          await new Promise((r) => setTimeout(r, 300));
        }
      } catch { /* Kamera verweigert: manuelle Eingabe bleibt möglich */ }
    })();
    return () => { stop = true; stream?.getTracks().forEach((tr) => tr.stop()); };
  }, [supported, onCode]);

  return (
    <div className="space-y-3">
      {supported ? (
        <>
          <video ref={video} className="aspect-video w-full rounded-lg bg-black object-cover" muted playsInline aria-label={t("diary.scanHint")} />
          <p className="flex items-center gap-2 text-sm text-fg-3"><ScanBarcode className="size-4" aria-hidden />{t("diary.scanHint")}</p>
        </>
      ) : <Alert tone="info">{t("diary.scanUnsupported")}</Alert>}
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
  useEffect(() => { if (state.ok) onCreated(); }, [state, onCreated]);
  const n = (k: string, label: string) => <Field label={label}>{(p) => <Input {...p} name={k} inputMode="decimal" placeholder={t("nutrition.unknown")} defaultValue={state.data?.[k]} />}</Field>;
  return (
    <form action={action} className="space-y-3">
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
