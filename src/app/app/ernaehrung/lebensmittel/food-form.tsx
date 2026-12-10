"use client";
import { useActionState } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { saveFoodAction } from "../actions";

type Values = Record<string, string | number | null>;

export function FoodForm({ values }: { values?: Values & { id?: string } }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveFoodAction, initialState);
  const v = (k: string) => String(state.data?.[k] ?? values?.[k] ?? "");
  const fe = (k: string) => (state.fieldErrors?.[k] ? t(state.fieldErrors[k] as MessageKey) : undefined);
  const num = (k: string, label: string) => (
    <Field label={label} error={fe(k)}>{(p) => <Input {...p} name={k} inputMode="decimal" defaultValue={v(k)} placeholder={t("nutrition.unknown")} />}</Field>
  );
  return (
    <form action={action}>
      {values?.id && <input type="hidden" name="id" value={values.id} />}
      <Card className="space-y-4 p-4 sm:p-6">
        <FormError error={state.error} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("training.name")} error={fe("name")}>{(p) => <Input {...p} name="name" required maxLength={160} defaultValue={v("name")} />}</Field>
          <Field label={t("nutrition.brand")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="brand" maxLength={120} defaultValue={v("brand")} />}</Field>
          <Field label={t("nutrition.barcode")} optionalLabel={t("common.optional")} error={fe("barcode")}>{(p) => <Input {...p} name="barcode" inputMode="numeric" pattern="[0-9]{6,14}" defaultValue={v("barcode")} />}</Field>
          <Field label={t("nutrition.unit")}>{(p) => (
            <Select {...p} name="unit" defaultValue={v("unit") || "g"}><option value="g">g</option><option value="ml">ml</option></Select>
          )}</Field>
        </div>
        <Alert tone="info">{t("nutrition.nutrientsHint")}</Alert>
        <fieldset className="grid gap-4 sm:grid-cols-4">
          <legend className="mb-2 text-sm font-medium">{t("nutrition.per100", { unit: v("unit") || "g" })}</legend>
          {num("kcal", t("nutrition.kcal"))}
          {num("protein_g", `${t("nutrition.protein")} (g)`)}
          {num("carbs_g", `${t("nutrition.carbs")} (g)`)}
          {num("fat_g", `${t("nutrition.fat")} (g)`)}
          {num("fiber_g", `${t("nutrition.fiber")} (g)`)}
          {num("sugar_g", `${t("nutrition.sugar")} (g)`)}
          {num("salt_g", `${t("nutrition.salt")} (g)`)}
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          {num("serving_size", t("nutrition.servingSize"))}
          <Field label={t("nutrition.servingLabel")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="serving_label" maxLength={60} defaultValue={v("serving_label")} />}</Field>
        </div>
        <div className="flex justify-end"><Button type="submit" loading={pending}>{t("common.save")}</Button></div>
      </Card>
    </form>
  );
}
