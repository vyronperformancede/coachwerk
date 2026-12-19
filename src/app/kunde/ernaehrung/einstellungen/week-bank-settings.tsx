"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PiggyBank, RotateCcw } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox, Input, Select } from "@/components/ui/form";
import { cn } from "@/components/ui/cn";
import { formatNumber } from "@/i18n/format";
import { BANK_BOOST_MAX, BANK_DAY_MIN, BANK_MODES, bankBase, type BankMode } from "@/lib/nutrition/smart";
import { saveWeekBankAction } from "../actions";

/** boost: Abweichung vom Tagesziel je Wochentag (0 = Montag), null = automatisch. */
export interface WeekBankValues { weekStart: number; mode: BankMode; boost: (number | null)[]; proteinFixed: boolean }

const AUTO: (number | null)[] = [null, null, null, null, null, null, null];
const round10 = (n: number) => Math.round(n / 10) * 10;

/**
 * Wochenkonto: Starttag der Woche, Verteilung (gleichmäßig / Trainingstage), Kalorien je Wochentag und fixes Protein.
 * Mit Tagesziel stehen die vorgeschlagenen Tageswerte direkt in den Feldern: Wer einen Tag ändert (auch nach unten),
 * legt ihn fest, die übrigen Tage gleichen sofort aus. Ohne Tagesziel wird die Abweichung je Tag eingetragen.
 */
export function WeekBankSettings({ values, kcalGoal }: { values: WeekBankValues; kcalGoal: number | null }) {
  const { t, locale } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [v, setV] = useState(values);
  // Während der Eingabe zählt der getippte Text des Feldes; unverändert verlassen legt den Tag nicht fest
  const [editing, setEditing] = useState<{ day: number; text: string; orig: string } | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: MessageKey } | null>(null);
  const goal = kcalGoal && kcalGoal > 0 ? kcalGoal : null;
  const days = Array.from({ length: 7 }, (_, k) => (v.weekStart + k) % 7);
  const base = goal ? bankBase(goal, v.boost) : null;
  const shown = (d: number) => (base ? (v.boost[d] != null ? Math.round(base[d]) : round10(base[d])) : null);
  const fixedSum = v.boost.reduce<number>((s, b) => s + (b ?? 0), 0);
  const noAuto = v.boost.every((b) => b != null) && fixedSum !== 0;
  const minDay = goal ? Math.round(goal * BANK_DAY_MIN) : null;
  const tooLow = !!base && !!minDay && base.some((k) => k < minDay);
  const customized = v.boost.some((b) => b != null);
  const sign = (n: number) => (n > 0 ? `+${formatNumber(n, locale)}` : n < 0 ? `−${formatNumber(-n, locale)}` : "±0");

  const setAdj = (d: number, adj: number | null) => setV((cur) => ({ ...cur, boost: cur.boost.map((b, i) => (i === d ? adj : b)) }));
  /** Getippten Wert übernehmen; `final` = Feld verlassen (dann auch außerhalb des Bereichs begrenzen). */
  const take = (d: number, text: string, final: boolean) => {
    if (text.trim() === "") { setAdj(d, null); return; }
    const n = Math.round(Number(text));
    if (!Number.isFinite(n)) return;
    const adj = goal ? n - goal : n;
    if (Math.abs(adj) <= BANK_BOOST_MAX) setAdj(d, adj);
    else if (final) setAdj(d, Math.sign(adj) * BANK_BOOST_MAX);
  };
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
        <legend className="mb-1 text-sm text-fg-2">{t(goal ? "smart.nutrition.bankSettings.dayKcal" : "smart.nutrition.bankSettings.boost")}</legend>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
          {days.map((d) => {
            const adj = v.boost[d];
            const fixed = adj != null;
            const value = editing?.day === d ? editing.text : goal ? String(shown(d) ?? "") : adj == null ? "" : String(adj);
            return (
              <label key={d} className="space-y-1 text-center text-xs">
                <span className="text-fg-3">{t(`training.weekdaysShort.${d}` as MessageKey)}</span>
                <Input type="number" inputMode="numeric" step={10} value={value}
                  min={goal ? goal - BANK_BOOST_MAX : -BANK_BOOST_MAX} max={goal ? goal + BANK_BOOST_MAX : BANK_BOOST_MAX}
                  placeholder={goal ? undefined : t("smart.nutrition.bankSettings.auto")}
                  aria-label={t(`training.weekdays.${d}` as MessageKey)}
                  className={cn("px-1 text-center tabular-nums", fixed ? "font-semibold ring-1 ring-gold" : goal && "text-fg-2")}
                  data-testid={`bank-day-${d}`} data-fixed={fixed ? "1" : "0"}
                  onFocus={() => setEditing({ day: d, text: value, orig: value })}
                  onChange={(e) => { const text = e.target.value; setEditing((ed) => ({ day: d, text, orig: ed?.day === d ? ed.orig : value })); take(d, text, false); }}
                  onBlur={(e) => { if (editing?.day === d && e.target.value !== editing.orig) take(d, e.target.value, true); setEditing(null); }} />
                <span className={cn("block tabular-nums", fixed ? "text-gold" : "text-fg-3")} data-testid={`bank-day-note-${d}`}>
                  {fixed ? sign(adj) : t("smart.nutrition.bankSettings.auto")}
                </span>
              </label>
            );
          })}
        </div>
        <p className="text-xs text-fg-3">
          {goal ? t("smart.nutrition.bankSettings.dayKcalHint", { kcal: formatNumber(goal, locale) }) : t("smart.nutrition.bankSettings.boostHint")}
        </p>
        {goal && (
          <p className="text-sm tabular-nums" data-testid="bank-week-sum">
            {t("smart.nutrition.bankSettings.weekSum", { kcal: formatNumber(goal * 7, locale) })}
          </p>
        )}
        {noAuto && <p role="alert" className="text-sm text-danger" data-testid="bank-no-auto">{t("smart.nutrition.bankSettings.noAuto")}</p>}
        {tooLow && minDay && <p role="alert" className="text-sm text-danger" data-testid="bank-too-low">{t("smart.nutrition.bankSettings.tooLow", { kcal: formatNumber(minDay, locale) })}</p>}
        {customized && (
          <button type="button" onClick={() => { setEditing(null); setV({ ...v, boost: [...AUTO] }); }} data-testid="bank-reset"
            className="inline-flex min-h-11 items-center gap-1.5 text-sm text-gold hover:underline">
            <RotateCcw className="size-4" aria-hidden />{t("smart.nutrition.bankSettings.reset")}
          </button>
        )}
      </fieldset>
      <Checkbox label={t("smart.nutrition.bankSettings.proteinFixed")} checked={v.proteinFixed} onChange={(e) => setV({ ...v, proteinFixed: e.target.checked })} data-testid="bank-protein-fixed" />
      {msg && <p role="status" className={cn("text-sm", msg.ok ? "text-success" : "text-danger")}>{t(msg.text)}</p>}
      <Button onClick={save} loading={pending} disabled={noAuto || tooLow} data-testid="bank-save">{t("smart.nutrition.bankSettings.save")}</Button>
    </Card>
  );
}
