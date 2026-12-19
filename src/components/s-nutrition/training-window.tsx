import { Dumbbell, Sandwich, Soup, Utensils } from "lucide-react";
import type { getT } from "@/i18n/server";
import { hhmm, type TrainingWindow } from "@/lib/nutrition/s2";

type T = Awaited<ReturnType<typeof getT>>["t"];

/** Zeitleiste: Mahlzeit vorher, Snack, Training, Mahlzeit danach. */
export function TrainingWindowTimeline({ w, t }: { w: TrainingWindow; t: T }) {
  const rows = [
    { icon: Utensils, title: t("sNutrition.window.pre"), time: t("sNutrition.window.range", { from: hhmm(w.pre.from), to: hhmm(w.pre.to) }), text: t("sNutrition.window.preText", { p: w.pre.protein_g, c: w.pre.carbs_g }), id: "pre" },
    { icon: Sandwich, title: t("sNutrition.window.snack"), time: t("sNutrition.window.range", { from: hhmm(w.snack.from), to: hhmm(w.snack.to) }), text: t("sNutrition.window.snackText", { c: w.snack.carbs_g }), id: "snack" },
    { icon: Dumbbell, title: t("sNutrition.window.training"), time: t("sNutrition.window.range", { from: hhmm(w.start), to: hhmm(w.start + w.minutes) }), text: t("sNutrition.window.trainingText", { min: w.minutes }), id: "training", strong: true },
    { icon: Soup, title: t("sNutrition.window.post"), time: t("sNutrition.window.range", { from: hhmm(w.post.from), to: hhmm(w.post.to) }), text: t("sNutrition.window.postText", { p: w.post.protein_g, c: w.post.carbs_g }), id: "post" },
  ];
  return (
    <ol className="relative space-y-4 border-l border-line pl-5">
      {rows.map((r) => (
        <li key={r.id} className="relative" data-testid={`window-${r.id}`}>
          <span className={`absolute -left-[1.95rem] top-0 flex size-7 items-center justify-center rounded-full border ${r.strong ? "border-gold bg-gold text-bg" : "border-line bg-surface text-gold"}`}><r.icon className="size-3.5" aria-hidden /></span>
          <p className="flex flex-wrap items-baseline gap-x-2 text-sm font-semibold">{r.title}<span className="font-normal tabular-nums text-fg-2">{r.time}</span></p>
          <p className="text-sm text-fg-2">{r.text}</p>
        </li>
      ))}
    </ol>
  );
}

