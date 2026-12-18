"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { ChevronLeft, ChevronRight, Minus, Plus, Square, Volume2 } from "lucide-react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { familyServings, scaleAmount } from "@/lib/nutrition/tools";

export interface CookIngredient { name: string; amount: number; unit: string }
export interface CookRecipe { name: string; servings: number; ingredients: CookIngredient[]; steps: string[]; perServing: { kcal: number | null; protein: number | null; carbs: number | null; fat: number | null } }

const KEY = "cw-family";
const subscribe = (cb: () => void) => { window.addEventListener("storage", cb); return () => window.removeEventListener("storage", cb); };
const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window;

function Stepper({ label, value, onChange, testid }: { label: string; value: number; onChange: (v: number) => void; testid: string }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-line px-3 py-1.5">
      <span className="text-sm">{label}</span>
      <span className="flex items-center gap-1">
        <Button size="sm" variant="ghost" aria-label={`${label} −`} disabled={value <= 0} onClick={() => onChange(value - 1)}><Minus className="size-4" aria-hidden /></Button>
        <span className="w-6 text-center font-semibold tabular-nums" data-testid={testid}>{value}</span>
        <Button size="sm" variant="ghost" aria-label={`${label} +`} disabled={value >= 12} onClick={() => onChange(value + 1)}><Plus className="size-4" aria-hidden /></Button>
      </span>
    </div>
  );
}

export function CookMode({ recipe }: { recipe: CookRecipe }) {
  const { t, locale } = useT();
  const stored = useSyncExternalStore(subscribe, () => localStorage.getItem(KEY), () => null);
  const family = (() => { try { const v = JSON.parse(stored ?? ""); return { adults: Number(v.adults) || 0, kids: Number(v.kids) || 0 }; } catch { return { adults: 2, kids: 0 }; } })();
  const setFamily = (f: { adults: number; kids: number }) => {
    localStorage.setItem(KEY, JSON.stringify(f));
    window.dispatchEvent(new StorageEvent("storage", { key: KEY }));
  };
  const servings = Math.max(0.5, familyServings(family.adults, family.kids));
  const [step, setStep] = useState(0);
  const [speaking, setSpeaking] = useState(false);
  const voice = useSyncExternalStore(() => () => {}, canSpeak, () => true);

  // Bildschirm im Kochmodus anlassen (wo der Browser es kann)
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const req = () => { navigator.wakeLock?.request("screen").then((l) => { lock = l; }).catch(() => {}); };
    req();
    const onVis = () => { if (document.visibilityState === "visible") req(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { document.removeEventListener("visibilitychange", onVis); lock?.release().catch(() => {}); };
  }, []);
  useEffect(() => () => { if (canSpeak()) window.speechSynthesis.cancel(); }, []);

  const read = (i: number) => {
    if (!canSpeak() || !recipe.steps[i]) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(recipe.steps[i]);
    u.lang = locale === "tr" ? "tr-TR" : locale === "en" ? "en-US" : "de-DE";
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(u);
  };
  const go = (i: number) => { setStep(i); if (speaking) read(i); };
  const stop = () => { if (canSpeak()) window.speechSynthesis.cancel(); setSpeaking(false); };
  const ps = recipe.perServing;

  return (
    <div className="space-y-4">
      <Card data-testid="cook-family">
        <CardHeader title={t("nutriTools.cook.family")} description={t("nutriTools.cook.recipeServings", { n: recipe.servings.toLocaleString(locale) })} />
        <CardBody className="space-y-2">
          <div className="grid gap-2 sm:grid-cols-2">
            <Stepper label={t("nutriTools.cook.adults")} value={family.adults} onChange={(v) => setFamily({ ...family, adults: v })} testid="cook-adults" />
            <Stepper label={t("nutriTools.cook.kids")} value={family.kids} onChange={(v) => setFamily({ ...family, kids: v })} testid="cook-kids" />
          </div>
          <p className="text-sm text-fg-2" data-testid="cook-servings">{t("nutriTools.cook.servings", { n: servings.toLocaleString(locale) })}</p>
          {ps.kcal != null && <p className="text-xs tabular-nums text-fg-3">{t("nutriTools.cook.perServing", { kcal: Math.round(ps.kcal), p: Math.round(ps.protein ?? 0), c: Math.round(ps.carbs ?? 0), f: Math.round(ps.fat ?? 0) })}</p>}
        </CardBody>
      </Card>
      <Card>
        <CardHeader title={t("nutriTools.cook.ingredients")} />
        <ul className="divide-y divide-line" data-testid="cook-ingredients">
          {recipe.ingredients.map((i, idx) => (
            <li key={idx} className="flex items-baseline justify-between gap-3 px-5 py-2 text-sm">
              <span className="min-w-0 break-words">{i.name}</span>
              <span className="shrink-0 font-semibold tabular-nums">{scaleAmount(i.amount, recipe.servings, servings).toLocaleString(locale)} {i.unit}</span>
            </li>
          ))}
        </ul>
      </Card>
      <Card data-testid="cook-steps">
        <CardHeader title={t("nutriTools.cook.steps")} description={recipe.steps.length ? t("nutriTools.cook.step", { n: step + 1, total: recipe.steps.length }) : undefined} />
        <CardBody className="space-y-4">
          {!recipe.steps.length ? <p className="text-sm text-fg-2">{t("nutriTools.cook.noSteps")}</p> : (
            <>
              <p className="min-h-24 text-lg leading-relaxed" aria-live="polite" data-testid="cook-step-text">{recipe.steps[step]}</p>
              <div className="flex gap-1" aria-hidden>
                {recipe.steps.map((_, i) => <span key={i} className={cn("h-1.5 flex-1 rounded-full", i <= step ? "bg-gold" : "bg-line")} />)}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="secondary" disabled={step === 0} onClick={() => go(step - 1)}><ChevronLeft className="size-4" aria-hidden />{t("nutriTools.cook.prev")}</Button>
                <Button variant="secondary" disabled={step >= recipe.steps.length - 1} onClick={() => go(step + 1)} data-testid="cook-next">{t("nutriTools.cook.next")}<ChevronRight className="size-4" aria-hidden /></Button>
                {voice && (speaking
                  ? <Button variant="ghost" onClick={stop}><Square className="size-4" aria-hidden />{t("nutriTools.cook.stop")}</Button>
                  : <Button variant="ghost" onClick={() => read(step)} data-testid="cook-read"><Volume2 className="size-4" aria-hidden />{t("nutriTools.cook.read")}</Button>)}
              </div>
              {!voice && <p className="text-xs text-fg-3">{t("nutriTools.cook.noVoice")}</p>}
            </>
          )}
          <p className="text-xs text-fg-3">{t("nutriTools.cook.awake")}</p>
        </CardBody>
      </Card>
    </div>
  );
}
