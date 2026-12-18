"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, Puzzle } from "lucide-react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/form";
import { cn } from "@/components/ui/cn";
import { swapsFor, type Macros, type PuzzleFood, type PuzzleResult } from "@/lib/nutrition/tools";
import { slotForHour } from "@/lib/validation/nutrition";
import { addLogAction } from "../actions";

export function PuzzleCard({ remaining, results, hasFoods, date }: { remaining: Macros | null; results: PuzzleResult[]; hasFoods: boolean; date: string }) {
  const { t } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [done, setDone] = useState<number | null>(null);
  const [error, setError] = useState(false);
  const add = (r: PuzzleResult, idx: number) => start(async () => {
    setError(false);
    const slot = slotForHour(new Date().getHours());
    for (const p of r.parts) {
      const res = await addLogAction({ id: crypto.randomUUID(), log_date: date, slot, food_id: p.id, recipe_id: null, amount: p.amount, unit: p.unit });
      if (!res.ok) { setError(true); return; }
    }
    setDone(idx);
    router.refresh();
  });
  return (
    <Card data-testid="macro-puzzle">
      <CardHeader title={<span className="flex items-center gap-2"><Puzzle className="size-4 text-gold" aria-hidden />{t("nutriTools.puzzle.title")}</span>} description={t("nutriTools.puzzle.lead")} />
      <CardBody className="space-y-3">
        {!remaining ? <p className="text-sm text-fg-2">{t("nutriTools.puzzle.noGoals")}</p> : (
          <>
            <p className="text-sm text-fg-2" data-testid="puzzle-rest">{t("nutriTools.puzzle.rest", { kcal: remaining.kcal, p: remaining.protein, c: remaining.carbs, f: remaining.fat })}</p>
            {remaining.kcal < 150 ? <p className="text-sm">{t("nutriTools.puzzle.tooLittle")}</p>
              : !hasFoods ? <p className="text-sm">{t("nutriTools.puzzle.noFoods")}</p>
              : (
                <ul className="space-y-2">
                  {results.map((r, i) => (
                    <li key={r.parts.map((p) => p.id).join("+")} className="rounded-lg border border-line p-3" data-testid="puzzle-option">
                      <p className="text-xs font-semibold uppercase tracking-wide text-gold">{t("nutriTools.puzzle.option", { n: i + 1 })}</p>
                      <ul className="mt-1 space-y-0.5 text-sm">
                        {r.parts.map((p) => <li key={p.id} className="break-words"><span className="font-semibold tabular-nums">{p.amount} {p.unit}</span> {p.name}</li>)}
                      </ul>
                      <p className="mt-1 text-xs tabular-nums text-fg-3">{t("nutriTools.puzzle.total", { kcal: r.total.kcal, p: r.total.protein, c: r.total.carbs, f: r.total.fat })}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Button size="sm" variant="secondary" disabled={pending || done === i} onClick={() => add(r, i)}>{t("nutriTools.puzzle.add")}</Button>
                        {done === i && <span className="text-sm text-success" role="status">{t("nutriTools.puzzle.added")}</span>}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            {error && <p className="text-sm text-danger" role="alert">{t("errors.generic")}</p>}
          </>
        )}
      </CardBody>
    </Card>
  );
}

export function SwapCard({ foods }: { foods: PuzzleFood[] }) {
  const { t } = useT();
  const [foodId, setFoodId] = useState(() => (foods.find((f) => swapsFor(f, 100, foods).length > 0) ?? foods[0])?.id ?? "");
  const [amount, setAmount] = useState(100);
  const food = foods.find((f) => f.id === foodId);
  const swaps = useMemo(() => (food ? swapsFor(food, amount, foods) : []), [food, amount, foods]);
  return (
    <Card data-testid="swap-list">
      <CardHeader title={<span className="flex items-center gap-2"><ArrowLeftRight className="size-4 text-gold" aria-hidden />{t("nutriTools.swap.title")}</span>} description={t("nutriTools.swap.lead")} />
      <CardBody className="space-y-3">
        {!foods.length ? <p className="text-sm text-fg-2">{t("nutriTools.swap.empty")}</p> : (
          <>
            <div className="grid grid-cols-[1fr_6rem] gap-2">
              <label className="min-w-0 text-sm">
                <span className="mb-1 block text-fg-2">{t("nutriTools.swap.pick")}</span>
                <Select value={foodId} onChange={(e) => setFoodId(e.target.value)} data-testid="swap-food">
                  {foods.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </Select>
              </label>
              <label className="text-sm">
                <span className="mb-1 block text-fg-2">{t("nutriTools.swap.amount")} ({food?.unit ?? "g"})</span>
                <Input type="number" inputMode="numeric" min={5} max={1000} step={5} value={amount}
                  onChange={(e) => setAmount(Math.min(1000, Math.max(5, Number(e.target.value) || 0)))} />
              </label>
            </div>
            {swaps.length === 0 ? <p className="text-sm text-fg-2">{t("nutriTools.swap.none")}</p> : (
              <ul className="divide-y divide-line rounded-lg border border-line">
                {swaps.map((s) => (
                  <li key={s.id} className="flex items-center gap-3 px-3 py-2 text-sm" data-testid="swap-option">
                    <span className="min-w-0 flex-1 break-words"><span className="font-semibold tabular-nums">{s.amount} {s.unit}</span> {s.name}
                      <span className="block text-xs tabular-nums text-fg-3">{s.macros.kcal} kcal · P {s.macros.protein} · K {s.macros.carbs} · F {s.macros.fat}</span>
                    </span>
                    <span className={cn("shrink-0 text-xs", s.proteinDiff > 0 ? "text-success" : s.proteinDiff < 0 ? "text-fg-3" : "text-fg-2")}>
                      {s.proteinDiff > 0 ? t("nutriTools.swap.more", { n: s.proteinDiff }) : s.proteinDiff < 0 ? t("nutriTools.swap.less", { n: s.proteinDiff }) : t("nutriTools.swap.same")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </CardBody>
    </Card>
  );
}
