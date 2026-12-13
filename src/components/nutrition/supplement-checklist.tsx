"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import { Check, Pill } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { SUPPLEMENT_TIMINGS } from "@/lib/nutrition/day-goals";
import { toggleSupplementIntakeAction } from "@/server/nutrition-goals-actions";
import type { SupplementItem } from "@/server/nutrition-goals";

/** Heute fällige Supplements nach Tageszeit zum Abhaken (optimistisch, Server bestätigt). */
export function SupplementChecklist({ date, due, taken, compact = false }: { date: string; due: SupplementItem[]; taken: string[]; compact?: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const [, start] = useTransition();
  const [done, setDone] = useOptimistic(new Set(taken), (s: Set<string>, a: { id: string; on: boolean }) => {
    const n = new Set(s); if (a.on) n.add(a.id); else n.delete(a.id); return n;
  });
  const toggle = (id: string) => start(async () => {
    const on = !done.has(id);
    setDone({ id, on });
    await toggleSupplementIntakeAction({ itemId: id, date, taken: on });
    router.refresh();
  });
  const count = due.filter((d) => done.has(d.id)).length;

  return (
    <section className="rounded-xl border border-line bg-surface p-4" aria-labelledby="supp-title" data-testid="supplement-checklist">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="supp-title" className="flex items-center gap-2 font-semibold"><Pill className="size-4 text-gold" aria-hidden />{compact ? t("nutriGoals.supplements.title") : t("nutriGoals.supplements.today")}</h2>
        <div className="flex items-center gap-3 text-sm">
          {due.length > 0 && <span className={count === due.length ? "text-success" : "text-fg-3"}>{count === due.length ? t("nutriGoals.supplements.allDone") : t("nutriGoals.supplements.progress", { taken: count, due: due.length })}</span>}
          {compact && <Link href="/kunde/ernaehrung/supplements" className="text-gold underline-offset-2 hover:underline">{t("nutriGoals.supplements.manage")}</Link>}
        </div>
      </div>
      {!due.length ? <p className="text-sm text-fg-3">{t("nutriGoals.supplements.noneToday")}</p> : (
        <div className="space-y-3">
          {SUPPLEMENT_TIMINGS.filter((tm) => due.some((d) => d.timing === tm)).map((tm) => (
            <div key={tm}>
              <h3 className="mb-1 text-xs font-medium uppercase tracking-wide text-fg-3">{t(`nutriGoals.supplements.timings.${tm}` as MessageKey)}</h3>
              <ul className="space-y-1">
                {due.filter((d) => d.timing === tm).map((d) => {
                  const on = done.has(d.id);
                  return (
                    <li key={d.id}>
                      <button type="button" role="checkbox" aria-checked={on} aria-label={t("nutriGoals.supplements.take", { name: d.name })} onClick={() => toggle(d.id)}
                        className="flex min-h-11 w-full items-center gap-3 rounded-lg px-2 text-left hover:bg-surface-2">
                        <span className={`flex size-6 shrink-0 items-center justify-center rounded-md border ${on ? "border-success bg-success text-black" : "border-line"}`} aria-hidden>
                          {on && <Check className="size-4" />}
                        </span>
                        <span className={`min-w-0 flex-1 ${on ? "text-fg-3 line-through" : ""}`}>
                          <span className="font-medium">{d.name}</span>{d.dose && <span className="text-fg-3"> · {d.dose}</span>}
                          {!compact && d.notes && <span className="block text-xs text-fg-3">{d.notes}</span>}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
