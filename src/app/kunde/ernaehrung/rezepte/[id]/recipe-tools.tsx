"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Field, Select } from "@/components/ui/form";
import { NumField, fromNum, toNum } from "@/components/s-nutrition/num-field";
import { DIARY_SLOTS, slotForHour } from "@/lib/validation/nutrition";
import { deleteImportedRecipeAction, logImportedRecipeAction, updateImportedRecipeAction } from "@/server/s-nutrition-actions";

interface Values { kcal: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null; servings: number }

export function LogRecipe({ id, date, hasValues }: { id: string; date: string; hasValues: boolean }) {
  const { t } = useT();
  const [portions, setPortions] = useState("1");
  const [slot, setSlot] = useState<string>(() => slotForHour(new Date().getHours()));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <NumField label={t("sNutrition.recipes.portions")} value={portions} onChange={setPortions} testId="recipe-portions" />
        <Field label={t("sNutrition.recipes.slot")}>{(p) => (
          <Select {...p} value={slot} onChange={(e) => setSlot(e.target.value)}>
            {DIARY_SLOTS.map((s) => <option key={s} value={s}>{t(`nutrition.slots.${s}` as MessageKey)}</option>)}
          </Select>
        )}</Field>
      </div>
      <Button disabled={!hasValues} loading={pending} data-testid="recipe-log" onClick={() => start(async () => {
        const r = await logImportedRecipeAction({ id, portions: toNum(portions) ?? 1, slot, date });
        setMsg(r.ok ? { ok: true, text: t("sNutrition.recipes.logged") } : { ok: false, text: t(r.error as MessageKey) });
      })}>{t("sNutrition.recipes.log")}</Button>
      {!hasValues && <p className="text-xs text-fg-3">{t("sNutrition.recipes.errors.noValues")}</p>}
      {msg && <Alert tone={msg.ok ? "success" : "danger"}>{msg.text}</Alert>}
    </div>
  );
}

export function EditValues({ id, initial }: { id: string; initial: Values }) {
  const { t } = useT();
  const router = useRouter();
  const [v, setV] = useState({ kcal: fromNum(initial.kcal), protein_g: fromNum(initial.protein_g), carbs_g: fromNum(initial.carbs_g), fat_g: fromNum(initial.fat_g), servings: String(initial.servings) });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const set = (k: keyof typeof v) => (x: string) => setV((o) => ({ ...o, [k]: x }));
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-5">
        <NumField label={t("sNutrition.recipes.servings")} value={v.servings} onChange={set("servings")} />
        <NumField label={t("sNutrition.recipes.kcal")} value={v.kcal} onChange={set("kcal")} />
        <NumField label={t("sNutrition.recipes.protein")} value={v.protein_g} onChange={set("protein_g")} />
        <NumField label={t("sNutrition.recipes.carbs")} value={v.carbs_g} onChange={set("carbs_g")} />
        <NumField label={t("sNutrition.recipes.fat")} value={v.fat_g} onChange={set("fat_g")} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" loading={pending} onClick={() => start(async () => {
          const r = await updateImportedRecipeAction({ id, servings: Math.round(toNum(v.servings) ?? 1), kcal: toNum(v.kcal), protein_g: toNum(v.protein_g), carbs_g: toNum(v.carbs_g), fat_g: toNum(v.fat_g) });
          setMsg(r.ok ? { ok: true, text: t("sNutrition.recipes.valuesSaved") } : { ok: false, text: t(r.error as MessageKey) });
          if (r.ok) router.refresh();
        })}>{t("sNutrition.recipes.saveValues")}</Button>
        <ConfirmButton label={t("sNutrition.recipes.remove")} question={t("sNutrition.recipes.removeConfirm")} onConfirm={async () => {
          const r = await deleteImportedRecipeAction(id);
          if (r.ok) router.push("/kunde/ernaehrung/rezepte");
        }} />
      </div>
      {msg && <Alert tone={msg.ok ? "success" : "danger"}>{msg.text}</Alert>}
    </div>
  );
}
