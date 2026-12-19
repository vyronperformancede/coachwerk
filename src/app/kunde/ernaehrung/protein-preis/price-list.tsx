"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Crown, Plus } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Field, Input } from "@/components/ui/form";
import { cn } from "@/components/ui/cn";
import { NumField, fromNum, toNum } from "@/components/s-nutrition/num-field";
import { centsPer20gProtein } from "@/lib/nutrition/s2";
import { deleteFoodPriceAction, saveFoodPriceAction } from "@/server/s-nutrition-actions";
import type { FoodPriceRow } from "@/server/s-nutrition";

const EMPTY = { id: null as string | null, name: "", protein: "", pack: "", price: "" };

export function PriceList({ prices, suggestions, locale }: { prices: FoodPriceRow[]; suggestions: { name: string; protein_per_100: number }[]; locale: string }) {
  const { t } = useT();
  const router = useRouter();
  const [f, setF] = useState(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const eur = (cents: number) => new Intl.NumberFormat(locale, { style: "currency", currency: "EUR" }).format(cents / 100);
  const ranked = prices
    .map((p) => ({ ...p, per20: centsPer20gProtein(p.price_cents, p.pack_g, p.protein_per_100) }))
    .sort((a, b) => (a.per20 ?? Infinity) - (b.per20 ?? Infinity));
  const set = (k: keyof typeof EMPTY) => (v: string) => setF((o) => ({ ...o, [k]: v }));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const price = toNum(f.price);
    start(async () => {
      const r = await saveFoodPriceAction({ id: f.id, name: f.name.trim(), protein_per_100: toNum(f.protein) ?? 0, pack_g: toNum(f.pack) ?? 0, price_cents: price === null ? 0 : Math.round(price * 100) });
      if (r.ok) { setF(EMPTY); router.refresh(); } else setError(r.error);
    });
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardBody className="space-y-3">
          <form onSubmit={submit} className="space-y-3" data-testid="price-form">
            <Field label={t("sNutrition.price.name")}>{(p) => <Input {...p} value={f.name} maxLength={80} required data-testid="price-name" onChange={(e) => set("name")(e.target.value)} />}</Field>
            <div className="grid grid-cols-3 gap-3">
              <NumField label={t("sNutrition.price.protein")} value={f.protein} onChange={set("protein")} testId="price-protein" />
              <NumField label={t("sNutrition.price.pack")} value={f.pack} onChange={set("pack")} testId="price-pack" />
              <NumField label={t("sNutrition.price.priceEur")} value={f.price} onChange={set("price")} testId="price-eur" />
            </div>
            {error && <Alert tone="danger">{t(error as MessageKey)}</Alert>}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" loading={pending} data-testid="price-add">{f.id ? t("sNutrition.price.update") : <><Plus className="size-4" aria-hidden />{t("sNutrition.price.add")}</>}</Button>
              {f.id && <Button variant="ghost" onClick={() => setF(EMPTY)}>{t("sNutrition.price.cancel")}</Button>}
            </div>
          </form>
          {suggestions.length > 0 && !f.id && (
            <div>
              <p className="text-sm font-medium">{t("sNutrition.price.fromList")}</p>
              <p className="text-xs text-fg-3">{t("sNutrition.price.fromListHint")}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {suggestions.map((s) => (
                  <button key={s.name} type="button" onClick={() => setF({ ...EMPTY, name: s.name, protein: fromNum(s.protein_per_100) })}
                    className="min-h-9 max-w-full truncate rounded-full border border-line px-3 text-xs hover:border-gold">{s.name} · {fromNum(s.protein_per_100)} g</button>
                ))}
              </div>
            </div>
          )}
        </CardBody>
      </Card>
      <Card data-testid="price-ranking">
        <CardHeader title={t("sNutrition.price.ranking")} description={t("sNutrition.price.note")} />
        <CardBody>
          {!ranked.length ? <p className="text-sm text-fg-2">{t("sNutrition.price.empty")}</p> : (
            <ul className="divide-y divide-line">
              {ranked.map((p, i) => (
                <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className={cn("flex items-center gap-1.5 text-sm font-medium", i === 0 && "text-gold")}>
                      {i === 0 && <Crown className="size-4 shrink-0" aria-label={t("sNutrition.price.cheapest")} />}<span className="truncate">{p.name}</span>
                    </span>
                    <span className="block text-xs text-fg-3">{t("sNutrition.price.pack1", { g: fromNum(p.pack_g), price: eur(p.price_cents) })} · {fromNum(p.protein_per_100)} g / 100 g</span>
                  </span>
                  <span className="text-sm font-semibold tabular-nums">{p.per20 !== null ? t("sNutrition.price.per20", { price: eur(p.per20) }) : "–"}</span>
                  <span className="flex gap-1">
                    <Button variant="ghost" size="sm" onClick={() => setF({ id: p.id, name: p.name, protein: fromNum(p.protein_per_100), pack: fromNum(p.pack_g), price: fromNum(p.price_cents / 100) })}>{t("sNutrition.price.edit")}</Button>
                    <ConfirmButton label={t("sNutrition.price.remove")} question={t("sNutrition.recipes.removeConfirm")} onConfirm={async () => { await deleteFoodPriceAction(p.id); router.refresh(); }} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
