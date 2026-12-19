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
import { BANK_BOOST_MAX, BANK_MODES, BANK_TRAIN_BUMP, bankBase, bankDayMin, typedOver, type BankMode } from "@/lib/nutrition/smart";
import { BankMinField, bankMinValid, type BankMinValue } from "@/components/nutrition/bank-min-field";
import { saveWeekBankAction } from "../actions";

/** boost: Abweichung vom Tagesziel je Wochentag (0 = Montag), null = automatisch. */
/** min: Untergrenze je Tag; minLocked = vom Coach festgelegt (nur Anzeige). */
export interface WeekBankValues { weekStart: number; mode: BankMode; boost: (number | null)[]; proteinFixed: boolean; min: BankMinValue; minLocked: boolean }

const AUTO: (number | null)[] = [null, null, null, null, null, null, null];
const round10 = (n: number) => Math.round(n / 10) * 10;

/**
 * Wochenkonto: Starttag der Woche, Verteilung (gleichmäßig / Trainingstage), Kalorien je Wochentag und fixes Protein.
 * Mit Tagesziel stehen die vorgeschlagenen Tageswerte direkt in den Feldern: Wer einen Tag ändert (auch nach unten),
 * legt ihn fest, die übrigen Tage gleichen sofort aus. Ohne Tagesziel wird die Abweichung je Tag eingetragen.
 */
export function WeekBankSettings({ values, kcalGoal, trainingDays = [] }: { values: WeekBankValues; kcalGoal: number | null; trainingDays?: number[] }) {
  const { t, locale } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [v, setV] = useState(values);
  // Während der Eingabe zählt der getippte Text des Feldes; unverändert verlassen legt den Tag nicht fest
  const [editing, setEditing] = useState<{ day: number; text: string; orig: string; fresh: boolean } | null>(null);
  // Zuletzt eingetippter Wert lag außerhalb von ±BANK_BOOST_MAX und wurde begrenzt
  const [clamped, setClamped] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: MessageKey } | null>(null);
  const goal = kcalGoal && kcalGoal > 0 ? kcalGoal : null;
  const days = Array.from({ length: 7 }, (_, k) => (v.weekStart + k) % 7);
  // Modus „Trainingstage": automatische Trainingstage bekommen im Vorschlag eine Erhöhung, die übrigen gleichen aus
  const train = v.mode === "training" ? trainingDays : [];
  const base = goal ? bankBase(goal, v.boost, undefined, train) : null;
  const trainBump = !!goal && train.some((d) => v.boost[d] == null) && v.boost.some((b, d) => b == null && !train.includes(d));
  const shown = (d: number) => (base ? (v.boost[d] != null ? Math.round(base[d]) : round10(base[d])) : null);
  const fixedSum = v.boost.reduce<number>((s, b) => s + (b ?? 0), 0);
  const noAuto = v.boost.every((b) => b != null) && fixedSum !== 0;
  const minDay = goal ? bankDayMin(goal, v.min.unit, v.min.value) : null;
  const minOk = bankMinValid(v.min);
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
    if (Math.abs(adj) <= BANK_BOOST_MAX) { setAdj(d, adj); setClamped(false); }
    else if (final) { setAdj(d, Math.sign(adj) * BANK_BOOST_MAX); setClamped(true); }
  };
  const save = () => start(async () => {
    setMsg(null);
    const { min, minLocked, ...rest } = v;
    const r = await saveWeekBankAction(minLocked ? rest : { ...rest, min });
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
                <Input type="text" inputMode={goal ? "numeric" : "text"} pattern={goal ? "[0-9]*" : undefined} autoComplete="off" value={value}
                  placeholder={goal ? undefined : t("smart.nutrition.bankSettings.auto")}
                  aria-label={t(`training.weekdays.${d}` as MessageKey)}
                  className={cn("px-1 text-center tabular-nums", fixed ? "font-semibold ring-1 ring-gold" : goal && "text-fg-2")}
                  data-testid={`bank-day-${d}`} data-fixed={fixed ? "1" : "0"}
                  onFocus={(e) => { setEditing({ day: d, text: value, orig: value, fresh: true }); e.currentTarget.select(); }}
                  onMouseUp={(e) => { if (editing?.day === d && editing.fresh) e.preventDefault(); }}
                  onPointerUp={(e) => { if (editing?.day === d && editing.fresh) e.preventDefault(); }}
                  onChange={(e) => {
                    let text = e.target.value;
                    // Erste Eingabe nach dem Antippen ersetzt den alten Wert (falls das Markieren nicht gegriffen hat)
                    const ed = editing?.day === d ? editing : null;
                    if (ed?.fresh) text = typedOver(ed.orig, text);
                    text = text.replace(goal ? /[^0-9]/g : /(?!^-)[^0-9]/g, "").slice(0, 5);
                    setEditing({ day: d, text, orig: ed ? ed.orig : value, fresh: false });
                    take(d, text, false);
                  }}
                  onBlur={(e) => { if (editing?.day === d && e.target.value !== editing.orig) take(d, e.target.value, true); setEditing(null); }} />
                <span className={cn("block tabular-nums", fixed ? "text-gold" : "text-fg-3")} data-testid={`bank-day-note-${d}`}>
                  {fixed ? sign(adj) : t(trainBump && train.includes(d) ? "smart.nutrition.bankSettings.autoTrain" : "smart.nutrition.bankSettings.auto")}
                </span>
              </label>
            );
          })}
        </div>
        <p className="text-xs text-fg-3">
          {goal ? t("smart.nutrition.bankSettings.dayKcalHint", { kcal: formatNumber(goal, locale) }) : t("smart.nutrition.bankSettings.boostHint")}
        </p>
        {trainBump && <p className="text-xs text-gold" data-testid="bank-train-bump">{t("smart.nutrition.bankSettings.trainBump", { pct: Math.round(BANK_TRAIN_BUMP * 100) })}</p>}
        {goal && v.mode === "training" && !trainingDays.length && <p className="text-xs text-fg-3" data-testid="bank-train-none">{t("smart.nutrition.bankSettings.trainNone")}</p>}
        {goal && (
          <p className="text-sm tabular-nums" data-testid="bank-week-sum">
            {t("smart.nutrition.bankSettings.weekSum", { kcal: formatNumber(goal * 7, locale) })}
          </p>
        )}
        {clamped && (
          <p role="status" className="text-sm text-fg-2" data-testid="bank-clamped">
            {t("smart.nutrition.bankSettings.clamped", { kcal: formatNumber(BANK_BOOST_MAX, locale) })}
          </p>
        )}
        {noAuto && <p role="alert" className="text-sm text-danger" data-testid="bank-no-auto">{t("smart.nutrition.bankSettings.noAuto")}</p>}
        {tooLow && minDay && <p role="alert" className="text-sm text-danger" data-testid="bank-too-low">{t("smart.nutrition.bankSettings.tooLow", { kcal: formatNumber(minDay, locale) })}</p>}
        {customized && (
          <button type="button" onClick={() => { setEditing(null); setClamped(false); setV({ ...v, boost: [...AUTO] }); }} data-testid="bank-reset"
            className="inline-flex min-h-11 items-center gap-1.5 text-sm text-gold hover:underline">
            <RotateCcw className="size-4" aria-hidden />{t("smart.nutrition.bankSettings.reset")}
          </button>
        )}
      </fieldset>
      <fieldset className="space-y-1 border-t border-line pt-4">
        <legend className="sr-only">{t("smart.nutrition.bankMin.label")}</legend>
        <BankMinField value={v.min} goal={goal} disabled={v.minLocked} onChange={(min) => setV({ ...v, min })} />
        {v.minLocked && <p className="text-xs text-gold" data-testid="bank-min-locked">{t("smart.nutrition.bankMin.locked")}</p>}
      </fieldset>
      <Checkbox label={t("smart.nutrition.bankSettings.proteinFixed")} checked={v.proteinFixed} onChange={(e) => setV({ ...v, proteinFixed: e.target.checked })} data-testid="bank-protein-fixed" />
      {msg && <p role="status" className={cn("text-sm", msg.ok ? "text-success" : "text-danger")}>{t(msg.text)}</p>}
      <Button onClick={save} loading={pending} disabled={noAuto || tooLow || !minOk} data-testid="bank-save">{t("smart.nutrition.bankSettings.save")}</Button>
    </Card>
  );
}
