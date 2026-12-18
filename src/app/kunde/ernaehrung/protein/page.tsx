import Link from "next/link";
import { ArrowLeft, Beef, Check } from "lucide-react";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { requireNutritionClient } from "@/server/nutri-gate";
import { isoDateInTz } from "@/server/training";
import { loadFrequentFoods, loadProteinData } from "@/server/nutri-tools";
import { proteinBoosts, proteinPerMealTarget, proteinSplit, proteinWeekAverage } from "@/lib/nutrition/r2";
import { DIARY_SLOTS } from "@/lib/validation/nutrition";
import { pageMetadata } from "@/lib/page-meta";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";

export const generateMetadata = () => pageMetadata("proteinSplit");

export default async function ProteinSplitPage() {
  const { clientId, user } = await requireNutritionClient();
  const { t } = await getT();
  const today = isoDateInTz(new Date());
  const [{ logs, weightKg }, foods] = await Promise.all([loadProteinData(clientId, today), loadFrequentFoods(clientId, user.id, today)]);
  const target = proteinPerMealTarget(weightKg);
  const day = proteinSplit(logs.filter((l) => l.day === today), DIARY_SLOTS, target);
  const week = proteinWeekAverage(logs, DIARY_SLOTS);
  const weak = day.weakest ? day.slots.find((s) => s.slot === day.weakest)! : null;
  const boosts = weak ? proteinBoosts(foods, target - weak.protein) : [];
  const slotName = (s: string) => t(`nutrition.slots.${s}` as MessageKey);
  const names = Object.fromEntries(DIARY_SLOTS.map((sl) => [sl, slotName(sl)]));
  const maxBar = Math.max(target * 1.5, ...day.slots.map((s) => s.protein), ...week.map((w) => w.avg));

  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-20 lg:pb-0">
      <Link href="/kunde/ernaehrung/werkzeuge" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-3 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("nutriTools.hub.title")}</Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("nutriExtra.protein.title")}</h1>
        <p className="mt-1 text-sm text-fg-2">{t("nutriExtra.protein.lead", { target })}</p>
        <p className="mt-1 text-xs text-fg-3">{weightKg ? t("nutriExtra.protein.targetFromWeight", { target, kg: Math.round(weightKg * 10) / 10 }) : t("nutriExtra.protein.targetDefault", { target })}</p>
      </div>
      <Card data-testid="protein-today">
        <CardHeader title={<span className="flex items-center gap-2"><Beef className="size-4 text-gold" aria-hidden />{t("nutriExtra.protein.today")}</span>}
          description={day.meals ? `${t("nutriExtra.protein.hits", { hits: day.hits, meals: day.slots.length })} · ${t("nutriExtra.protein.total", { g: day.total })}` : undefined} />
        <CardBody className="space-y-4">
          {!day.meals ? <p className="text-sm text-fg-2">{t("nutriExtra.protein.empty")}</p> : (
            <>
              <Bars target={target} maxBar={maxBar} names={names} rows={day.slots.map((s) => ({ slot: s.slot, value: s.protein }))} />
              {weak ? (
                <div className="rounded-lg border border-line bg-surface-2 p-3 text-sm" data-testid="protein-boosts">
                  <p>{t("nutriExtra.protein.weakest", { slot: slotName(weak.slot), target })}</p>
                  {boosts.length ? (
                    <ul className="mt-2 list-disc space-y-1 pl-5">
                      {boosts.map((b) => <li key={b.id}>{t("nutriExtra.protein.boost", { amount: b.amount, unit: b.unit, name: b.name, p: b.protein, kcal: b.kcal })}</li>)}
                    </ul>
                  ) : <p className="mt-2 text-fg-2">{t("nutriExtra.protein.noBoosts")}</p>}
                </div>
              ) : <p className="text-sm text-success">{t("nutriExtra.protein.allGood")}</p>}
            </>
          )}
        </CardBody>
      </Card>
      <Card data-testid="protein-week">
        <CardHeader title={t("nutriExtra.protein.week")} />
        <CardBody>
          {!week.length ? <p className="text-sm text-fg-2">{t("nutriExtra.protein.weekEmpty")}</p> : <Bars target={target} maxBar={maxBar} names={names} rows={week.map((w) => ({ slot: w.slot, value: w.avg }))} />}
        </CardBody>
      </Card>
    </div>
  );
}

function Bars({ rows, target, maxBar, names }: { rows: { slot: string; value: number }[]; target: number; maxBar: number; names: Record<string, string> }) {
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.slot} className="grid grid-cols-[6.5rem_1fr_3.5rem] items-center gap-2 text-sm">
          <span className="truncate text-fg-2">{names[r.slot] ?? r.slot}</span>
          <span className="relative h-3 overflow-hidden rounded-full bg-surface-2">
            <span className={cn("absolute inset-y-0 left-0 rounded-full", r.value >= target ? "bg-gold" : "bg-fg-3/60")} style={{ width: `${Math.min(100, (r.value / maxBar) * 100)}%` }} />
            <span aria-hidden className="absolute inset-y-0 w-0.5 bg-fg" style={{ left: `${(target / maxBar) * 100}%` }} />
          </span>
          <span className="flex items-center justify-end gap-1 tabular-nums">{r.value} g{r.value >= target && <Check className="size-3.5 text-gold" aria-hidden />}</span>
        </li>
      ))}
    </ul>
  );
}
