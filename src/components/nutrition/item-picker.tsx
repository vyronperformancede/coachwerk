"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { X } from "lucide-react";
import { useT } from "@/i18n/client";
import { Badge } from "@/components/ui/feedback";
import { Input } from "@/components/ui/form";
import type { ItemRef } from "@/lib/nutrition/plan";

export function ItemPicker({ open, onClose, onPick, search, title }: {
  open: boolean; onClose: () => void; onPick: (item: ItemRef) => void; search: (q: string) => Promise<ItemRef[]>; title?: string;
}) {
  const { t } = useT();
  const ref = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<ItemRef[]>([]);
  const [pending, start] = useTransition();
  const [added, setAdded] = useState<string | null>(null);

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

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="item-picker-title"
      className="m-auto w-[min(640px,calc(100vw-1rem))] rounded-xl border border-line bg-surface p-0 text-fg backdrop:bg-black/70">
      <div className="flex items-center justify-between border-b border-line p-4">
        <h2 id="item-picker-title" className="font-semibold">{title ?? t("nutrition.editor.pickerTitle")}</h2>
        <button type="button" onClick={onClose} className="flex size-11 items-center justify-center rounded-lg hover:bg-surface-2" aria-label={t("common.close")}>
          <X className="size-5" aria-hidden />
        </button>
      </div>
      <div className="p-4">
        <label className="sr-only" htmlFor="item-picker-q">{t("nutrition.searchFoods")}</label>
        <Input id="item-picker-q" type="search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("nutrition.searchFoods")} />
      </div>
      <ul className="max-h-[55vh] overflow-y-auto px-2 pb-4" aria-busy={pending}>
        {!pending && hits.length === 0 && <li className="p-4 text-sm text-fg-3">{t("nutrition.noFoods")}</li>}
        {hits.map((h) => (
          <li key={`${h.kind}-${h.id}`}>
            <button type="button" onClick={() => { onPick(h); setAdded(h.id); setTimeout(() => setAdded(null), 1200); }}
              className="flex min-h-12 w-full items-center justify-between gap-2 rounded-lg px-3 text-left hover:bg-surface-2 focus-visible:bg-surface-2">
              <span><span className="block text-sm">{h.name}</span><span className="block text-xs text-fg-3">{describe(h)}</span></span>
              {added === h.id ? <Badge tone="success">✓</Badge> : h.kind === "recipe" ? <Badge tone="gold">{t("nutrition.editor.recipeBadge")}</Badge> : null}
            </button>
          </li>
        ))}
      </ul>
    </dialog>
  );
}
