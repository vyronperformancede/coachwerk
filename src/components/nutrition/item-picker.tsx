"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { ArrowLeft, X } from "lucide-react";
import { useT } from "@/i18n/client";
import { Badge } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { isVirtualFood, itemNutrients, type ItemRef } from "@/lib/nutrition/plan";
import { defaultQuantity, parseAmount, quantityToAmount, type QuantityMode } from "@/lib/nutrition/quantity";

/**
 * Auswahl eines Lebensmittels oder Rezepts. Nach dem Klick auf einen Treffer folgt direkt die Mengeneingabe
 * (Menge + Einheit); erst „Hinzufügen“ übergibt den Eintrag. `onPick` erhält die Menge in g/ml (Lebensmittel)
 * bzw. Portionen (Rezept).
 */
export function ItemPicker({ open, onClose, onPick, search, resolve, title }: {
  open: boolean; onClose: () => void; onPick: (item: ItemRef, amount: number) => void; search: (q: string) => Promise<ItemRef[]>; title?: string;
  /** Übernimmt einen Treffer aus der Grunddatenbank als echtes Lebensmittel (vor der Mengeneingabe). */
  resolve?: (key: string) => Promise<ItemRef | null>;
}) {
  const { t } = useT();
  const ref = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<ItemRef[]>([]);
  const [pending, start] = useTransition();
  const [added, setAdded] = useState<string | null>(null);
  const [sel, setSel] = useState<ItemRef | null>(null);
  const [qty, setQty] = useState("");
  const [mode, setMode] = useState<QuantityMode>("base");

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const id = setTimeout(() => start(async () => setHits(await search(q))), 250);
    return () => clearTimeout(id);
  }, [q, open, search]);

  const describe = (h: ItemRef) => {
    if (h.kind === "recipe") return `${t("nutrition.editor.recipeBadge")} · ${h.perServing.kcal ?? "?"} kcal / ${t("nutrition.serving")}`;
    const k = h.per100.kcal;
    return `${h.brand ? `${h.brand} · ` : ""}${k === null || k === undefined ? t("nutrition.unknown") : `${Number(k)} kcal`} / 100 ${h.unit}`;
  };

  const [failed, setFailed] = useState(false);
  const choose = (h: ItemRef) => {
    if (isVirtualFood(h)) {
      if (!resolve) return;
      const key = h.id;
      start(async () => {
        const real = await resolve(key).catch(() => null);
        setFailed(!real);
        if (real) choose(real);
      });
      return;
    }
    const d = defaultQuantity(h);
    setSel(h);
    setMode(d.mode);
    setQty(String(d.value).replace(".", ","));
  };

  const amount = sel ? quantityToAmount(sel, parseAmount(qty), mode) : null;
  const preview = sel && amount !== null ? itemNutrients(sel, amount) : null;

  const confirm = (e: FormEvent) => {
    e.preventDefault();
    if (!sel || amount === null) return;
    onPick(sel, amount);
    setAdded(sel.id);
    setTimeout(() => setAdded(null), 1200);
    setSel(null);
    // Fokus zurück in die Suche, damit weitere Einträge schnell folgen können
    setTimeout(() => document.getElementById("item-picker-q")?.focus(), 0);
  };

  return (
    <dialog ref={ref} onClose={() => { setSel(null); onClose(); }} aria-labelledby="item-picker-title"
      className="m-auto w-[min(640px,calc(100vw-1rem))] rounded-xl border border-line bg-surface p-0 text-fg backdrop:bg-black/70">
      <div className="flex items-center justify-between border-b border-line p-4">
        <h2 id="item-picker-title" className="font-semibold">{title ?? t("nutrition.editor.pickerTitle")}</h2>
        <button type="button" onClick={onClose} className="flex size-11 items-center justify-center rounded-lg hover:bg-surface-2" aria-label={t("common.close")}>
          <X className="size-5" aria-hidden />
        </button>
      </div>
      {sel ? (
        <form onSubmit={confirm} className="space-y-4 p-4" data-testid="item-quantity">
          <div className="flex items-start gap-2">
            <button type="button" onClick={() => setSel(null)} className="-ml-2 flex size-11 shrink-0 items-center justify-center rounded-lg text-fg-2 hover:bg-surface-2 hover:text-fg"
              aria-label={t("nutrition.editor.backToSearch")}>
              <ArrowLeft className="size-5" aria-hidden />
            </button>
            <div className="min-w-0 pt-1.5">
              <p className="font-medium">{sel.name}</p>
              <p className="text-xs text-fg-3">{describe(sel)}</p>
            </div>
          </div>
          <div className="grid grid-cols-[1fr_minmax(0,1.3fr)] gap-3">
            <label className="block space-y-1 text-sm">
              <span>{t("nutrition.amount")}</span>
              <Input autoFocus inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} onFocus={(e) => e.currentTarget.select()}
                aria-invalid={amount === null} aria-describedby="item-quantity-hint" />
            </label>
            <label className="block space-y-1 text-sm">
              <span>{t("nutrition.editor.unit")}</span>
              {sel.kind === "food" ? (
                <Select value={mode} onChange={(e) => {
                  const next = e.target.value as QuantityMode;
                  setMode(next);
                  setQty(next === "serving" ? "1" : String(sel.serving_size ?? 100).replace(".", ","));
                }} disabled={!sel.serving_size}>
                  <option value="base">{sel.unit}</option>
                  {sel.serving_size ? <option value="serving">{t("nutrition.editor.portionOf", { size: String(sel.serving_size).replace(".", ","), unit: sel.unit })}</option> : null}
                </Select>
              ) : (
                <Select value="serving" disabled><option value="serving">{t("nutrition.editor.servingsUnit")}</option></Select>
              )}
            </label>
          </div>
          <p id="item-quantity-hint" className="text-sm tabular-nums text-fg-2" aria-live="polite">
            {preview ? (
              <>
                {sel.kind === "food" && mode === "serving" && <span>{t("nutrition.editor.equals", { amount: `${String(amount).replace(".", ",")} ${sel.unit}` })} · </span>}
                {preview.kcal ?? "?"} kcal · {t("nutrition.abbr.protein")} {preview.protein_g ?? "?"} · {t("nutrition.abbr.carbs")} {preview.carbs_g ?? "?"} · {t("nutrition.abbr.fat")} {preview.fat_g ?? "?"}
              </>
            ) : <span className="text-danger">{t("nutrition.editor.invalidAmount")}</span>}
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={() => setSel(null)}>{t("nutrition.editor.backToSearch")}</Button>
            <Button type="submit" disabled={amount === null}>{t("nutrition.editor.confirmAdd")}</Button>
          </div>
        </form>
      ) : (
        <>
          <div className="p-4">
            <label className="sr-only" htmlFor="item-picker-q">{t("nutrition.searchFoods")}</label>
            <Input id="item-picker-q" type="search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("nutrition.searchFoods")} />
          </div>
          <ul className="max-h-[55vh] overflow-y-auto px-2 pb-4" aria-busy={pending}>
            {failed && <li className="p-4 text-sm text-danger">{t("errors.generic")}</li>}
            {!pending && hits.length === 0 && <li className="p-4 text-sm text-fg-3">{t("nutrition.noFoods")}</li>}
            {hits.map((h) => (
              <li key={`${h.kind}-${h.id}`}>
                <button type="button" onClick={() => choose(h)}
                  className="flex min-h-12 w-full items-center justify-between gap-2 rounded-lg px-3 text-left hover:bg-surface-2 focus-visible:bg-surface-2">
                  <span><span className="block text-sm">{h.name}</span><span className="block text-xs text-fg-3">{describe(h)}</span></span>
                  {added === h.id ? <Badge tone="success">✓</Badge> : h.kind === "recipe" ? <Badge tone="gold">{t("nutrition.editor.recipeBadge")}</Badge>
                    : h.kind === "food" && (h.base_id || h.source === "bls") ? <Badge>{t("nutrition.baseBadge")}</Badge> : null}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </dialog>
  );
}
