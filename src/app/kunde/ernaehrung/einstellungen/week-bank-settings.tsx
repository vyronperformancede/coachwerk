"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PiggyBank } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox, Input, Select } from "@/components/ui/form";
import { cn } from "@/components/ui/cn";
import { formatNumber } from "@/i18n/format";
import { BANK_BOOST_MAX, BANK_MODES, type BankMode } from "@/lib/nutrition/smart";
import { saveWeekBankAction } from "../actions";

export interface WeekBankValues { weekStart: number; mode: BankMode; boost: number[]; proteinFixed: boolean }

/**
 * Wochenkonto 2.0: Starttag der Woche, Verteilung (gleichmäßig / Trainingstage), Extra-kcal je Wochentag
 * mit Live-Vorschau des Wochenplans und fixes Protein.
 */
export function WeekBankSettings({ values, kcalGoal }: { values: WeekBankValues; kcalGoal: number | null }) {
  const { t, locale } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [v, setV] = useState(values);
  const [msg, setMsg] = useState<{ ok: boolean; text: MessageKey } | null>(null);
  const days = Array.from({ length: 7 }, (_, k) => (v.weekStart + k) % 7);
  const allBoosted = v.boost.every((b) => b > 0);
  const boostSum = v.boost.reduce((s, b) => s + b, 0);
  const plain = v.boost.filter((b) => b === 0).length;
  const preview = kcalGoal && boostSum > 0 && plain
    ? days.map((d) => `${t(`training.weekdaysShort.${d}` as MessageKey)} ${formatNumber(Math.round((kcalGoal + (v.boost[d] > 0 ? v.boost[d] : -boostSum / plain)) / 10) * 10, locale)}`).join(" · ")
    : null;
  const save = () => start(async () => {
    setMsg(null);
    const r = await saveWeekBankAction(v);
    setMsg(r.ok ? { ok: true, text: "common.savedSuccess" } : { ok: false, text: (r.error ?? "errors.generic") as MessageKey });
    if (r.ok) router.refresh();
  });

  return (
    <Card className="space-y-4 p-4" data-testid="week-bank-settings" id="wochenkonto">
      <div>
        <h2 className="flex items-center gap-2 font-semibold"><PiggyBank className="size-4 text-gold" aria-hidden />{t("smart.nutrition.bankSettings.title")}</h2>
        <p className="text-sm text-fg-3">{t("smart.nutrition.bankSettings.lead")}</p>
      </div>
      <label className="block space-y-1 text-sm">
        <span className="text-fg-2">{t("smart.nutrition.bankSettings.weekStart")}</span>
        <Select value={String(v.weekStart)} onChange={(e) => setV({ ...v, weekStart: Number(e.target.value) })} data-testid="bank-week-start">
          {Array.from({ length: 7 }, (_, i) => <option key={i} value={i}>{t(`training.weekdays.${i}` as MessageKey)}</option>)}
        </Select>
      </label>
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm text-fg-2">{t("smart.nutrition.bankSettings.mode")}</legend>
        {BANK_MODES.map((m) => (
          <label key={m} className={cn("flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm", v.mode === m ? "border-gold bg-gold/5" : "border-line")}>
            <input type="radio" name="bank-mode" value={m} checked={v.mode === m} onChange={() => setV({ ...v, mode: m })} className="accent-[var(--color-gold)]" data-testid={`bank-mode-${m}`} />
            {t(`smart.nutrition.bankSettings.modes.${m}` as MessageKey)}
          </label>
        ))}
        {v.mode === "training" && <p className="text-xs text-fg-3">{t("smart.nutrition.bankSettings.modeHint")}</p>}
      </fieldset>
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm text-fg-2">{t("smart.nutrition.bankSettings.boost")}</legend>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
          {days.map((d) => (
            <label key={d} className="space-y-1 text-center text-xs">
              <span className="text-fg-3">{t(`training.weekdaysShort.${d}` as MessageKey)}</span>
              <Input type="number" inputMode="numeric" min={0} max={BANK_BOOST_MAX} step={50} value={v.boost[d] || ""} placeholder="0"
                aria-label={t(`training.weekdays.${d}` as MessageKey)} className="px-1 text-center" data-testid={`bank-boost-${d}`}
                onChange={(e) => { const n = Math.max(0, Math.min(BANK_BOOST_MAX, Math.round(Number(e.target.value) || 0))); setV({ ...v, boost: v.boost.map((b, i) => (i === d ? n : b)) }); }} />
            </label>
          ))}
        </div>
        <p className="text-xs text-fg-3">{t("smart.nutrition.bankSettings.boostHint")}</p>
        {preview && <p className="text-sm tabular-nums" data-testid="bank-preview">{t("smart.nutrition.bankSettings.preview", { list: preview })}</p>}
      </fieldset>
      <Checkbox label={t("smart.nutrition.bankSettings.proteinFixed")} checked={v.proteinFixed} onChange={(e) => setV({ ...v, proteinFixed: e.target.checked })} data-testid="bank-protein-fixed" />
      {msg && <p role="status" className={cn("text-sm", msg.ok ? "text-success" : "text-danger")}>{t(msg.text)}</p>}
      <Button onClick={save} loading={pending} disabled={allBoosted} data-testid="bank-save">{t("smart.nutrition.bankSettings.save")}</Button>
    </Card>
  );
}
