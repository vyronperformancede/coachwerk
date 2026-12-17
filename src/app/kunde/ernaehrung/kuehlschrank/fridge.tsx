"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { Camera, Check, ChefHat, Clock, ImagePlus, Loader2, Plus, RefreshCw, RotateCcw, ShoppingBasket, Sparkles, X } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Alert, Badge } from "@/components/ui/feedback";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { downscaleImage } from "@/lib/files/downscale-image";
import { DIETS, type Diet, type MealShare } from "@/lib/ai/menu-prompt";
import { FRIDGE_EXTRA_MAX, FRIDGE_MAX_INGREDIENTS, FRIDGE_MAX_PHOTOS, FRIDGE_TIMES, type FridgeRecipe, type FridgeResult, type FridgeTime } from "@/lib/ai/fridge-prompt";
import { MEAL_SLOTS, type MealSlot } from "@/lib/validation/nutrition";
import { suggestFridgeRecipesAction } from "@/server/fridge-recipe-actions";
import { fitTone } from "../speisekarte/scanner";
import { addQuickLogAction } from "../actions";

/** Mahlzeit nach Uhrzeit vorschlagen: zuhause bis 10:30 Frühstück, bis 15:30 Mittag, danach Abendessen. */
function slotByTime(d = new Date()): MealSlot {
  const m = d.getHours() * 60 + d.getMinutes();
  return m < 10 * 60 + 30 ? "breakfast" : m < 15 * 60 + 30 ? "lunch" : "dinner";
}

export function FridgeRecipes({ today, hideCalories, remainingScans }: { today: string; hideCalories: boolean; remainingScans: number }) {
  const { t } = useT();
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const [photos, setPhotos] = useState<{ blob: Blob; url: string }[]>([]);
  const [extra, setExtra] = useState("");
  const [diets, setDiets] = useState<Diet[]>([]);
  const [share, setShare] = useState<MealShare>("last");
  const [time, setTime] = useState<FridgeTime>("30");
  const [result, setResult] = useState<FridgeResult | null>(null);
  const [off, setOff] = useState<string[]>([]);
  const [added, setAdded] = useState("");
  const [left, setLeft] = useState(remainingScans);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => () => photos.forEach((p) => URL.revokeObjectURL(p.url)), [photos]);

  async function addFiles(list: FileList | null) {
    setError(null);
    const files = [...(list ?? [])].slice(0, FRIDGE_MAX_PHOTOS - photos.length);
    const next: { blob: Blob; url: string }[] = [];
    for (const f of files) {
      const blob = await downscaleImage(f, 1600, 0.8);
      next.push({ blob, url: URL.createObjectURL(blob) });
    }
    setPhotos((p) => [...p, ...next].slice(0, FRIDGE_MAX_PHOTOS));
    if (camera.current) camera.current.value = "";
    if (gallery.current) gallery.current.value = "";
  }

  function run(mode: "photos" | "list") {
    start(async () => {
      setError(null);
      if (!navigator.onLine) { setError("diary.offline"); return; }
      const fd = new FormData();
      if (mode === "photos") {
        photos.forEach((p, i) => fd.append("photo", p.blob, `fridge-${i + 1}.jpg`));
        fd.set("extra", extra);
      } else {
        (result?.ingredients ?? []).filter((i) => !off.includes(i)).forEach((i) => fd.append("ingredient", i));
        fd.set("extra", added);
      }
      diets.forEach((d) => fd.append("diet", d));
      fd.set("share", share);
      fd.set("time", time);
      try {
        const r = await suggestFridgeRecipesAction(fd);
        if (!r.ok) { setError(r.error); return; }
        setResult(r.result);
        setOff([]);
        setAdded("");
        setLeft(r.remainingScans);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } catch {
        setError("fridge.errors.provider");
      }
    });
  }

  function reset() {
    setResult(null);
    setPhotos([]);
    setExtra("");
    setError(null);
  }

  const toggleDiet = (d: Diet) => setDiets((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur.filter((x) => !(d === "vegan" && x === "vegetarian") && !(d === "vegetarian" && x === "vegan")), d]));
  const canRun = photos.length > 0 || extra.trim().length >= 2;

  if (result) {
    const best = result.recipes.filter((r) => r.matchesDiet).slice(0, 3);
    const rest = result.recipes.filter((r) => !best.includes(r));
    const kept = result.ingredients.filter((i) => !off.includes(i));
    return (
      <div className="space-y-4" data-testid="fridge-results">
        {error && <Alert tone="warning">{t(error as MessageKey)}</Alert>}
        <TargetLine target={result.target} hideCalories={hideCalories} />
        {best.length === 0 && <Alert tone="info">{t("fridge.noDietMatch")}</Alert>}
        <section aria-labelledby="fridge-best" className="space-y-3">
          <h2 id="fridge-best" className="flex items-center gap-2 font-semibold"><Sparkles className="size-4 text-gold" aria-hidden />{t("fridge.bestTitle")}</h2>
          {[...best, ...rest].map((r, i) => <RecipeCard key={r.title} recipe={r} rank={i + 1} open={i === 0} today={today} hideCalories={hideCalories} hasGoals={result.hasGoals} />)}
        </section>

        <section className="space-y-3 rounded-xl border border-line bg-surface p-4" aria-labelledby="fridge-ingredients" data-testid="fridge-ingredients">
          <div>
            <h2 id="fridge-ingredients" className="font-semibold">{t("fridge.ingredientsTitle", { count: kept.length })}</h2>
            <p className="text-xs text-fg-3">{t("fridge.ingredientsHint")}</p>
          </div>
          <ul className="flex flex-wrap gap-2">
            {result.ingredients.map((i) => {
              const on = !off.includes(i);
              return (
                <li key={i}>
                  <button type="button" aria-pressed={on} onClick={() => setOff((cur) => (on ? [...cur, i] : cur.filter((x) => x !== i)))}
                    className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-sm ${on ? "border-gold/60 text-fg" : "border-line text-fg-3 line-through"}`}>
                    {on ? <Check className="size-3.5 text-gold" aria-hidden /> : <X className="size-3.5" aria-hidden />}{i}
                  </button>
                </li>
              );
            })}
          </ul>
          <Field label={t("fridge.addLabel")} optionalLabel={t("common.optional")}>
            {(p) => <Input {...p} value={added} onChange={(e) => setAdded(e.target.value)} maxLength={FRIDGE_EXTRA_MAX} placeholder={t("fridge.extraPlaceholder")} />}
          </Field>
          <Button type="button" variant="secondary" className="w-full" onClick={() => run("list")} loading={pending}
            disabled={pending || left <= 0 || (kept.length === 0 && added.trim().length < 2) || kept.length > FRIDGE_MAX_INGREDIENTS} data-testid="fridge-refine">
            <RefreshCw className="size-4" aria-hidden />{t("fridge.refine")}
          </Button>
          {pending && <p role="status" className="flex items-center gap-2 text-xs text-fg-3"><Loader2 className="size-3 animate-spin" aria-hidden />{t("fridge.workingHint")}</p>}
        </section>

        <p className="text-xs text-fg-3">{t("fridge.estimateNote")}</p>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="secondary" onClick={reset}><RotateCcw className="size-4" aria-hidden />{t("fridge.again")}</Button>
          <Link href="/kunde/ernaehrung" className="text-sm text-gold hover:underline">{t("fridge.toDiary")}</Link>
        </div>
        <p className="text-xs text-fg-3" data-testid="fridge-scans-left">{t("fridge.scansLeft", { count: left })}</p>
      </div>
    );
  }

  return (
    <div className="space-y-5" data-testid="fridge-form">
      {error && <Alert tone="warning">{t(error as MessageKey)}</Alert>}
      <section className="space-y-3">
        <h2 className="font-semibold">{t("fridge.step1")}</h2>
        <input ref={camera} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden data-testid="fridge-camera-input"
          onChange={(e) => void addFiles(e.target.files)} />
        <input ref={gallery} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} aria-hidden data-testid="fridge-photo-input"
          onChange={(e) => void addFiles(e.target.files)} />
        {photos.length > 0 && (
          <ul className="flex gap-3">
            {photos.map((p, i) => (
              <li key={p.url} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element -- lokale Vorschau (Blob-URL) */}
                <img src={p.url} alt={t("fridge.photoAlt", { n: i + 1 })} className="h-28 w-24 rounded-lg border border-line object-cover" />
                <button type="button" onClick={() => setPhotos((cur) => cur.filter((x) => x !== p))} aria-label={t("fridge.removePhoto", { n: i + 1 })}
                  className="absolute -right-2 -top-2 flex size-8 items-center justify-center rounded-full border border-line bg-surface text-fg-2 hover:text-danger">
                  <X className="size-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
        {photos.length < FRIDGE_MAX_PHOTOS && (
          <div className="grid gap-2 sm:grid-cols-2">
            <Button type="button" variant={photos.length ? "secondary" : "primary"} onClick={() => camera.current?.click()}>
              <Camera className="size-4" aria-hidden />{photos.length ? t("fridge.addPhoto") : t("fridge.takePhoto")}
            </Button>
            <Button type="button" variant="secondary" onClick={() => gallery.current?.click()}>
              <ImagePlus className="size-4" aria-hidden />{t("fridge.fromGallery")}
            </Button>
          </div>
        )}
        <p className="text-xs text-fg-3">{t("fridge.photoTip")}</p>
        <Field label={t("fridge.extraLabel")} optionalLabel={t("common.optional")}>
          {(p) => <Textarea {...p} value={extra} onChange={(e) => setExtra(e.target.value)} maxLength={FRIDGE_EXTRA_MAX} rows={2} className="min-h-16" placeholder={t("fridge.extraPlaceholder")} data-testid="fridge-extra" />}
        </Field>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">{t("fridge.step2")}</h2>
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("menuScan.dietLabel")}>
          {DIETS.map((d) => {
            const on = diets.includes(d);
            return (
              <button key={d} type="button" aria-pressed={on} onClick={() => toggleDiet(d)}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-sm ${on ? "border-gold bg-gold/10 text-gold" : "border-line text-fg-2 hover:border-gold/60"}`}>
                {on && <Check className="size-4" aria-hidden />}{t(`menuScan.diets.${d}` as MessageKey)}
              </button>
            );
          })}
        </div>
        <fieldset className="mt-2 space-y-1">
          <legend className="text-sm text-fg-2">{t("fridge.timeLabel")}</legend>
          <div className="grid grid-cols-3 gap-2">
            {FRIDGE_TIMES.map((m) => (
              <label key={m} className={`flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border px-2 text-sm ${time === m ? "border-gold text-fg" : "border-line text-fg-2"}`}>
                <input type="radio" name="time" value={m} checked={time === m} onChange={() => setTime(m)} className="accent-[var(--cw-accent)]" />
                {t(`fridge.times.${m}` as MessageKey)}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="mt-2 space-y-1">
          <legend className="text-sm text-fg-2">{t("menuScan.shareLabel")}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {(["last", "more"] as const).map((s) => (
              <label key={s} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm ${share === s ? "border-gold text-fg" : "border-line text-fg-2"}`}>
                <input type="radio" name="share" value={s} checked={share === s} onChange={() => setShare(s)} className="accent-[var(--cw-accent)]" />
                {t(`menuScan.share.${s}` as MessageKey)}
              </label>
            ))}
          </div>
        </fieldset>
      </section>

      <div className="space-y-2">
        <Button type="button" className="w-full" onClick={() => run("photos")} disabled={!canRun || pending} loading={pending} data-testid="fridge-submit">
          <ChefHat className="size-4" aria-hidden />{pending ? t("fridge.working") : t("fridge.submit")}
        </Button>
        {pending && <p role="status" className="flex items-center gap-2 text-xs text-fg-3"><Loader2 className="size-3 animate-spin" aria-hidden />{t("fridge.workingHint")}</p>}
        <p className="text-xs text-fg-3" data-testid="fridge-scans-left">{t("fridge.scansLeft", { count: left })}</p>
      </div>
    </div>
  );
}

function TargetLine({ target, hideCalories }: { target: FridgeResult["target"]; hideCalories: boolean }) {
  const { t } = useT();
  if (target.kcal == null && target.protein_g == null) return <p className="text-sm text-fg-2">{t("fridge.noGoals")}</p>;
  const parts = [
    !hideCalories && target.kcal != null && `${target.kcal}\u00a0kcal`,
    target.protein_g != null && `${t("nutrition.abbr.protein")}\u00a0${target.protein_g}\u00a0g`,
    target.carbs_g != null && `${t("nutrition.abbr.carbs")}\u00a0${target.carbs_g}\u00a0g`,
    target.fat_g != null && `${t("nutrition.abbr.fat")}\u00a0${target.fat_g}\u00a0g`,
  ].filter(Boolean).join(" · ");
  return <p className="rounded-lg border border-line bg-bg-2 px-3 py-2 text-sm text-fg-2" data-testid="fridge-target">{t("menuScan.targetLine", { values: parts })}</p>;
}

function RecipeCard({ recipe, rank, open, today, hideCalories, hasGoals }: { recipe: FridgeRecipe; rank: number; open: boolean; today: string; hideCalories: boolean; hasGoals: boolean }) {
  const { t } = useT();
  const [slot, setSlot] = useState<MealSlot>(() => slotByTime());
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const fit = fitTone(recipe.score);
  const macros = [
    !hideCalories && `${recipe.kcal} kcal`,
    `${t("nutrition.abbr.protein")} ${recipe.protein_g}`, `${t("nutrition.abbr.carbs")} ${recipe.carbs_g}`, `${t("nutrition.abbr.fat")} ${recipe.fat_g}`,
  ].filter(Boolean).join(" · ");

  async function log() {
    setState("saving");
    try {
      const r = await addQuickLogAction({ id: crypto.randomUUID(), log_date: today, slot, name: recipe.title.slice(0, 160), kcal: recipe.kcal, protein_g: recipe.protein_g, carbs_g: recipe.carbs_g, fat_g: recipe.fat_g });
      setState(r.ok ? "saved" : "error");
    } catch {
      setState("error");
    }
  }

  return (
    <article className="space-y-3 rounded-xl border border-line bg-surface p-4" data-testid="fridge-recipe">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold"><span className="mr-1 text-gold">{rank}.</span>{recipe.title}</h3>
          <p className="text-xs tabular-nums text-fg-3">{macros}</p>
          <p className="mt-0.5 flex items-center gap-1 text-xs text-fg-3"><Clock className="size-3" aria-hidden />{t("fridge.minutes", { count: recipe.minutes })}</p>
        </div>
        {hasGoals && <div className="shrink-0"><Badge tone={fit.tone}>{t(`menuScan.fit.${fit.key}` as MessageKey)}</Badge></div>}
      </div>
      {recipe.why && <p className="text-sm text-fg-2">{recipe.why}</p>}
      {!recipe.matchesDiet && <p className="text-xs text-warning">{t("fridge.dietMismatch")}</p>}
      {recipe.missing > 0 && <p className="flex items-center gap-1.5 text-xs text-fg-2"><ShoppingBasket className="size-3.5 text-gold" aria-hidden />{t("fridge.missingNote", { count: recipe.missing })}</p>}
      <details open={open} className="group rounded-lg border border-line bg-bg-2">
        <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-medium">{t("fridge.howTo")}</summary>
        <div className="space-y-3 border-t border-line px-3 py-3 text-sm">
          <div>
            <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-fg-3">{t("fridge.ingredients")}</h4>
            <ul className="space-y-1">
              {recipe.ingredients.map((i) => (
                <li key={`${i.name}-${i.amount}`} className="flex justify-between gap-3">
                  <span className={i.source === "missing" ? "text-gold" : undefined}>
                    {i.source === "missing" && <Plus className="mr-1 inline size-3" aria-hidden />}{i.name}
                    {i.source === "missing" && <span className="ml-1 text-xs">({t("fridge.missing")})</span>}
                    {i.source === "basic" && <span className="ml-1 text-xs text-fg-3">({t("fridge.basic")})</span>}
                  </span>
                  <span className="shrink-0 tabular-nums text-fg-3">{i.amount}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-fg-3">{t("fridge.steps")}</h4>
            <ol className="list-decimal space-y-1 pl-5 text-fg-2">
              {recipe.steps.map((s, i) => <li key={i}>{s}</li>)}
            </ol>
          </div>
        </div>
      </details>
      <div className="flex flex-wrap items-center gap-2">
        {state === "saved" ? (
          <p role="status" className="flex min-h-11 items-center gap-1 text-sm text-success"><Check className="size-4" aria-hidden />{t("menuScan.logged", { slot: t(`nutrition.slots.${slot}` as MessageKey) })}</p>
        ) : (
          <>
            <Select aria-label={t("menuScan.slotLabel")} value={slot} onChange={(e) => setSlot(e.target.value as MealSlot)} className="w-auto">
              {MEAL_SLOTS.map((s) => <option key={s} value={s}>{t(`nutrition.slots.${s}` as MessageKey)}</option>)}
            </Select>
            <Button type="button" variant={rank === 1 ? "primary" : "secondary"} onClick={() => void log()} loading={state === "saving"}>{t("fridge.log")}</Button>
          </>
        )}
        {state === "error" && <p role="alert" className="text-xs text-danger">{t("errors.generic")}</p>}
      </div>
    </article>
  );
}
