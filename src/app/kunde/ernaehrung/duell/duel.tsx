"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Crown, ScanBarcode, Search, Swords } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/form";
import { cn } from "@/components/ui/cn";
import { isVirtualFood, type FoodRef, type ItemRef } from "@/lib/nutrition/plan";
import { productDuel, type DuelSide } from "@/lib/nutrition/r2";
import type { Macros } from "@/lib/nutrition/tools";
import { slotForHour } from "@/lib/validation/nutrition";
import { addLogAction, lookupBarcodeAction, resolveBaseFoodClientAction, searchClientItemsAction } from "../actions";
import { Scanner } from "../add-entry";

interface Pick { food: FoodRef; amount: number }

const num = (v: unknown) => Number(v ?? 0) || 0;
const toSide = (p: Pick): DuelSide => ({
  name: p.food.name, amount: p.amount, unit: p.food.unit,
  per100: { kcal: num(p.food.per100.kcal), protein: num(p.food.per100.protein_g), carbs: num(p.food.per100.carbs_g), fat: num(p.food.per100.fat_g) },
});
const label = (f: FoodRef) => (f.brand ? `${f.name} (${f.brand})` : f.name);

const initialPick = (f: FoodRef | null): Pick | null => (f ? { food: f, amount: f.serving_size && f.serving_size > 0 ? Math.round(f.serving_size) : 100 } : null);

export function ProductDuel({ remaining, date, initialA, initialB }: { remaining: Macros | null; date: string; initialA: FoodRef | null; initialB: FoodRef | null }) {
  const { t } = useT();
  const router = useRouter();
  const [a, setA] = useState<Pick | null>(() => initialPick(initialA));
  const [b, setB] = useState<Pick | null>(() => initialPick(initialB));
  const [pending, start] = useTransition();
  const [added, setAdded] = useState(false);
  const [error, setError] = useState(false);
  const result = a && b ? productDuel(toSide(a), toSide(b), remaining) : null;
  const winnerPick = result?.winner === "a" ? a : result?.winner === "b" ? b : null;

  const addWinner = () => start(async () => {
    if (!winnerPick) return;
    setError(false);
    let food = winnerPick.food;
    if (isVirtualFood(food)) {
      const r = await resolveBaseFoodClientAction(food.id);
      if (!r.ok || r.item.kind !== "food") { setError(true); return; }
      food = r.item;
    }
    const res = await addLogAction({ id: crypto.randomUUID(), log_date: date, slot: slotForHour(new Date().getHours()), food_id: food.id, recipe_id: null, amount: winnerPick.amount, unit: food.unit });
    if (!res.ok) { setError(true); return; }
    setAdded(true);
    router.refresh();
  });

  return (
    <div className="space-y-4">
      <p className="text-sm text-fg-2" data-testid="duel-rest">
        {remaining ? t("nutriExtra.duel.rest", { kcal: remaining.kcal, p: remaining.protein, c: remaining.carbs, f: remaining.fat }) : t("nutriExtra.duel.noGoals")}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <SidePicker title={t("nutriExtra.duel.sideA")} pick={a} onPick={(p) => { setA(p); setAdded(false); }} testId="duel-a"
          state={result ? (result.winner === "a" ? "win" : result.winner === "b" ? "lose" : "tie") : null} fits={result?.a.fits} />
        <SidePicker title={t("nutriExtra.duel.sideB")} pick={b} onPick={(p) => { setB(p); setAdded(false); }} testId="duel-b"
          state={result ? (result.winner === "b" ? "win" : result.winner === "a" ? "lose" : "tie") : null} fits={result?.b.fits} />
      </div>
      {!result ? <p className="text-sm text-fg-3">{t("nutriExtra.duel.pick")}</p> : (
        <Card data-testid="duel-result">
          <CardHeader title={<span className="flex items-center gap-2"><Swords className="size-4 text-gold" aria-hidden />
            {winnerPick ? t("nutriExtra.duel.winner", { name: winnerPick.food.name }) : t("nutriExtra.duel.tie")}</span>} />
          <CardBody className="space-y-3">
            <ul className="space-y-1 text-sm">
              {result.reasons.map((r) => <li key={r}>{t(`nutriExtra.duel.reasons.${r}` as MessageKey)}</li>)}
            </ul>
            <div className="overflow-hidden rounded-lg border border-line">
              <table className="w-full text-sm tabular-nums">
                <thead className="bg-surface-2 text-xs text-fg-3">
                  <tr><th className="px-3 py-2 text-left font-medium" scope="col"><span className="sr-only">{t("nutriExtra.duel.kcal")}</span></th>
                    <th className="px-3 py-2 text-right font-medium" scope="col">A</th><th className="px-3 py-2 text-right font-medium" scope="col">B</th></tr>
                </thead>
                <tbody>
                  {([["kcal", "kcal", ""], ["protein", "protein", " g"], ["carbs", "carbs", " g"], ["fat", "fat", " g"]] as const).map(([k, key, unit]) => (
                    <tr key={k} className="border-t border-line">
                      <th scope="row" className="px-3 py-2 text-left font-normal text-fg-2">{t(`nutriExtra.duel.${key}` as MessageKey)}</th>
                      <Cell v={result.a.macros[k]} unit={unit} better={k === "protein" ? result.a.macros[k] > result.b.macros[k] : result.a.macros[k] < result.b.macros[k]} />
                      <Cell v={result.b.macros[k]} unit={unit} better={k === "protein" ? result.b.macros[k] > result.a.macros[k] : result.b.macros[k] < result.a.macros[k]} />
                    </tr>
                  ))}
                  <tr className="border-t border-line">
                    <th scope="row" className="px-3 py-2 text-left font-normal text-fg-2">{t("nutriExtra.duel.density")}</th>
                    <Cell v={result.a.proteinPer100kcal} unit=" g" better={result.a.proteinPer100kcal > result.b.proteinPer100kcal} />
                    <Cell v={result.b.proteinPer100kcal} unit=" g" better={result.b.proteinPer100kcal > result.a.proteinPer100kcal} />
                  </tr>
                </tbody>
              </table>
            </div>
            {winnerPick && (
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" variant="secondary" onClick={addWinner} loading={pending} disabled={added} data-testid="duel-add">{t("nutriExtra.duel.add", { name: winnerPick.food.name })}</Button>
                {added && <span className="text-sm text-success" role="status">{t("nutriExtra.duel.added")}</span>}
                {error && <span className="text-sm text-danger" role="alert">{t("errors.generic")}</span>}
              </div>
            )}
          </CardBody>
        </Card>
      )}
    </div>
  );
}

function Cell({ v, unit, better }: { v: number; unit: string; better: boolean }) {
  return <td className={cn("px-3 py-2 text-right", better && "font-semibold text-gold")}>{v.toLocaleString()}{unit}</td>;
}

function SidePicker({ title, pick, onPick, testId, state, fits }: {
  title: string; pick: Pick | null; onPick: (p: Pick | null) => void; testId: string; state: "win" | "lose" | "tie" | null; fits?: boolean;
}) {
  const { t } = useT();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<FoodRef[] | null>(null);
  const [scan, setScan] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const choose = (food: ItemRef) => {
    if (food.kind !== "food") return;
    onPick(initialPick(food));
    setHits(null); setQ(""); setScan(false); setMsg(null);
  };
  const lookup = (code: string) => start(async () => {
    setMsg(null);
    const r = await lookupBarcodeAction(code);
    if (r.ok) choose(r.item); else { setMsg(r.error); setScan(false); }
  });
  const search = () => {
    const term = q.trim();
    if (/^[0-9]{6,14}$/.test(term)) { lookup(term); return; }
    if (term.length < 2) return;
    start(async () => {
      setMsg(null);
      const r = (await searchClientItemsAction(term)).filter((x): x is FoodRef => x.kind === "food" && x.per100.kcal != null).slice(0, 8);
      setHits(r);
      if (!r.length) setMsg("nutriExtra.duel.noHits");
    });
  };

  return (
    <Card data-testid={testId} className={cn(state === "win" && "border-gold", state === "lose" && "opacity-80")}>
      <CardHeader title={<span className="flex items-center gap-2">{state === "win" && <Crown className="size-4 text-gold" aria-hidden />}{title}</span>}
        action={pick ? <Button size="sm" variant="ghost" onClick={() => onPick(null)}>{t("nutriExtra.duel.change")}</Button> : undefined} />
      <CardBody className="space-y-3">
        {pick ? (
          <>
            <div>
              <p className="break-words font-semibold">{label(pick.food)}</p>
              <p className="text-xs text-fg-3">{t("nutriExtra.duel.per100", { kcal: Math.round(num(pick.food.per100.kcal)), unit: pick.food.unit })}</p>
            </div>
            <label className="block text-sm">
              <span className="text-fg-2">{t("nutriExtra.duel.amount", { unit: pick.food.unit })}</span>
              <Input type="number" inputMode="numeric" min={1} max={2000} value={pick.amount} className="mt-1"
                onChange={(e) => onPick({ ...pick, amount: Math.max(1, Math.min(2000, Number(e.target.value) || 1)) })} />
            </label>
            {fits !== undefined && (
              <p className={cn("text-sm font-medium", fits ? "text-success" : "text-warning")}>{fits ? t("nutriExtra.duel.fits") : t("nutriExtra.duel.over")}</p>
            )}
          </>
        ) : scan ? (
          <Scanner onCode={lookup} pending={pending} />
        ) : (
          <>
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); search(); }}>
              <label className="sr-only" htmlFor={`${testId}-q`}>{t("nutriExtra.duel.search")}</label>
              <Input id={`${testId}-q`} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("nutriExtra.duel.search")} />
              <Button type="submit" variant="secondary" loading={pending} aria-label={t("nutriExtra.duel.find")}><Search className="size-4" aria-hidden /></Button>
            </form>
            <Button variant="secondary" className="w-full" onClick={() => setScan(true)} data-testid={`${testId}-scan`}>
              <ScanBarcode className="size-4" aria-hidden />{t("nutriExtra.duel.camera")}
            </Button>
            {hits && hits.length > 0 && (
              <ul className="divide-y divide-line rounded-lg border border-line">
                {hits.map((h) => (
                  <li key={h.id}>
                    <button type="button" onClick={() => choose(h)} className="flex min-h-11 w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-surface-2">
                      <span className="min-w-0 break-words">{label(h)}</span>
                      <span className="shrink-0 text-xs tabular-nums text-fg-3">{Math.round(num(h.per100.kcal))} kcal</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        {msg && <p className="text-sm text-warning" role="status">{t(msg as MessageKey)}</p>}
      </CardBody>
    </Card>
  );
}
