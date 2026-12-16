"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { Camera, Check, ChevronDown, ImagePlus, Lightbulb, Loader2, RotateCcw, Sparkles, X } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Alert, Badge, type BadgeTone } from "@/components/ui/feedback";
import { Select } from "@/components/ui/form";
import { downscaleImage } from "@/lib/files/downscale-image";
import { DIETS, MENU_MAX_PHOTOS, type Diet, type MealShare, type MenuDish, type MenuResult } from "@/lib/ai/menu-prompt";
import { MEAL_SLOTS, type MealSlot } from "@/lib/validation/nutrition";
import { scanMenuAction } from "@/server/menu-scan-actions";
import { addQuickLogAction } from "../actions";

/** Mahlzeit nach Uhrzeit vorschlagen: im Restaurant bis 15:30 Uhr Mittagessen, danach Abendessen. */
function slotByTime(d = new Date()): MealSlot {
  return d.getHours() * 60 + d.getMinutes() < 15 * 60 + 30 ? "lunch" : "dinner";
}

export function fitTone(score: number): { tone: BadgeTone; key: "great" | "good" | "ok" | "poor" } {
  return score >= 80 ? { tone: "success", key: "great" } : score >= 68 ? { tone: "gold", key: "good" } : score >= 50 ? { tone: "neutral", key: "ok" } : { tone: "warning", key: "poor" };
}

export function MenuScanner({ today, hideCalories, remainingScans }: { today: string; hideCalories: boolean; remainingScans: number }) {
  const { t } = useT();
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const [photos, setPhotos] = useState<{ blob: Blob; url: string }[]>([]);
  const [diets, setDiets] = useState<Diet[]>([]);
  const [share, setShare] = useState<MealShare>("last");
  const [result, setResult] = useState<MenuResult | null>(null);
  const [left, setLeft] = useState(remainingScans);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [showAll, setShowAll] = useState(false);

  useEffect(() => () => photos.forEach((p) => URL.revokeObjectURL(p.url)), [photos]);

  async function addFiles(list: FileList | null) {
    setError(null);
    const files = [...(list ?? [])].slice(0, MENU_MAX_PHOTOS - photos.length);
    const next: { blob: Blob; url: string }[] = [];
    for (const f of files) {
      const blob = await downscaleImage(f, 1600, 0.8);
      next.push({ blob, url: URL.createObjectURL(blob) });
    }
    setPhotos((p) => [...p, ...next].slice(0, MENU_MAX_PHOTOS));
    if (camera.current) camera.current.value = "";
    if (gallery.current) gallery.current.value = "";
  }

  function scan() {
    start(async () => {
      setError(null);
      if (!navigator.onLine) { setError("diary.offline"); return; }
      const fd = new FormData();
      photos.forEach((p, i) => fd.append("photo", p.blob, `menu-${i + 1}.jpg`));
      diets.forEach((d) => fd.append("diet", d));
      fd.set("share", share);
      try {
        const r = await scanMenuAction(fd);
        if (!r.ok) { setError(r.error); return; }
        setResult(r.result);
        setLeft(r.remainingScans);
        setShowAll(false);
      } catch {
        setError("menuScan.errors.provider");
      }
    });
  }

  function reset() {
    setResult(null);
    setPhotos([]);
    setError(null);
  }

  const toggleDiet = (d: Diet) => setDiets((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur.filter((x) => !(d === "vegan" && x === "vegetarian") && !(d === "vegetarian" && x === "vegan")), d]));

  if (result) {
    const best = result.dishes.filter((d) => d.matchesDiet).slice(0, 3);
    const rest = result.dishes.filter((d) => !best.includes(d));
    return (
      <div className="space-y-4" data-testid="menu-results">
        <TargetLine target={result.target} hideCalories={hideCalories} />
        {best.length === 0 && <Alert tone="info">{t("menuScan.noDietMatch")}</Alert>}
        {best.length > 0 && (
          <section aria-labelledby="menu-best" className="space-y-3">
            <h2 id="menu-best" className="flex items-center gap-2 font-semibold"><Sparkles className="size-4 text-gold" aria-hidden />{t("menuScan.bestTitle")}</h2>
            {best.map((d, i) => <DishCard key={d.name} dish={d} rank={i + 1} today={today} hideCalories={hideCalories} hasGoals={result.hasGoals} />)}
          </section>
        )}
        {rest.length > 0 && (
          <section className="rounded-xl border border-line bg-surface">
            <button type="button" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll}
              className="flex min-h-11 w-full items-center justify-between gap-2 px-4 py-3 text-left font-semibold">
              <span>{t("menuScan.moreTitle", { count: rest.length })}</span>
              <ChevronDown className={`size-4 transition-transform ${showAll ? "rotate-180" : ""}`} aria-hidden />
            </button>
            {showAll && (
              <ul className="divide-y divide-line border-t border-line">
                {rest.map((d) => <li key={d.name} className="p-3"><DishCard dish={d} today={today} hideCalories={hideCalories} hasGoals={result.hasGoals} compact /></li>)}
              </ul>
            )}
          </section>
        )}
        <p className="text-xs text-fg-3">{t("menuScan.estimateNote")}</p>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="secondary" onClick={reset}><RotateCcw className="size-4" aria-hidden />{t("menuScan.again")}</Button>
          <Link href="/kunde/ernaehrung" className="text-sm text-gold hover:underline">{t("menuScan.toDiary")}</Link>
        </div>
        <p className="text-xs text-fg-3" data-testid="menu-scans-left">{t("menuScan.scansLeft", { count: left })}</p>
      </div>
    );
  }

  return (
    <div className="space-y-5" data-testid="menu-scanner">
      {error && <Alert tone="warning">{t(error as MessageKey)}</Alert>}
      <section className="space-y-3">
        <h2 className="font-semibold">{t("menuScan.step1")}</h2>
        <input ref={camera} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden data-testid="menu-camera-input"
          onChange={(e) => void addFiles(e.target.files)} />
        <input ref={gallery} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} aria-hidden data-testid="menu-photo-input"
          onChange={(e) => void addFiles(e.target.files)} />
        {photos.length > 0 && (
          <ul className="flex gap-3">
            {photos.map((p, i) => (
              <li key={p.url} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element -- lokale Vorschau (Blob-URL) */}
                <img src={p.url} alt={t("menuScan.photoAlt", { n: i + 1 })} className="h-28 w-24 rounded-lg border border-line object-cover" />
                <button type="button" onClick={() => setPhotos((cur) => cur.filter((x) => x !== p))} aria-label={t("menuScan.removePhoto", { n: i + 1 })}
                  className="absolute -right-2 -top-2 flex size-8 items-center justify-center rounded-full border border-line bg-surface text-fg-2 hover:text-danger">
                  <X className="size-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
        {photos.length < MENU_MAX_PHOTOS && (
          <div className="grid gap-2 sm:grid-cols-2">
            <Button type="button" variant={photos.length ? "secondary" : "primary"} onClick={() => camera.current?.click()}>
              <Camera className="size-4" aria-hidden />{photos.length ? t("menuScan.addPage") : t("menuScan.takePhoto")}
            </Button>
            <Button type="button" variant="secondary" onClick={() => gallery.current?.click()}>
              <ImagePlus className="size-4" aria-hidden />{t("menuScan.fromGallery")}
            </Button>
          </div>
        )}
        <p className="text-xs text-fg-3">{t("menuScan.photoTip")}</p>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">{t("menuScan.step2")}</h2>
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
        <Button type="button" className="w-full" onClick={scan} disabled={!photos.length || pending} loading={pending} data-testid="menu-scan-submit">
          <Sparkles className="size-4" aria-hidden />{pending ? t("menuScan.scanning") : t("menuScan.scan")}
        </Button>
        {pending && <p role="status" className="flex items-center gap-2 text-xs text-fg-3"><Loader2 className="size-3 animate-spin" aria-hidden />{t("menuScan.scanningHint")}</p>}
        <p className="text-xs text-fg-3" data-testid="menu-scans-left">{t("menuScan.scansLeft", { count: left })}</p>
      </div>
    </div>
  );
}

function TargetLine({ target, hideCalories }: { target: MenuResult["target"]; hideCalories: boolean }) {
  const { t } = useT();
  if (target.kcal == null && target.protein_g == null) return <p className="text-sm text-fg-2">{t("menuScan.noGoals")}</p>;
  const parts = [
    !hideCalories && target.kcal != null && `${target.kcal}\u00a0kcal`,
    target.protein_g != null && `${t("nutrition.abbr.protein")}\u00a0${target.protein_g}\u00a0g`,
    target.carbs_g != null && `${t("nutrition.abbr.carbs")}\u00a0${target.carbs_g}\u00a0g`,
    target.fat_g != null && `${t("nutrition.abbr.fat")}\u00a0${target.fat_g}\u00a0g`,
  ].filter(Boolean).join(" · ");
  return <p className="rounded-lg border border-line bg-bg-2 px-3 py-2 text-sm text-fg-2" data-testid="menu-target">{t("menuScan.targetLine", { values: parts })}</p>;
}

function DishCard({ dish, rank, today, hideCalories, hasGoals, compact }: { dish: MenuDish; rank?: number; today: string; hideCalories: boolean; hasGoals: boolean; compact?: boolean }) {
  const { t } = useT();
  const [slot, setSlot] = useState<MealSlot>(() => slotByTime());
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const fit = fitTone(dish.score);
  const macros = [
    !hideCalories && `${dish.kcal} kcal`,
    `${t("nutrition.abbr.protein")} ${dish.protein_g}`, `${t("nutrition.abbr.carbs")} ${dish.carbs_g}`, `${t("nutrition.abbr.fat")} ${dish.fat_g}`,
  ].filter(Boolean).join(" · ");

  async function log() {
    setState("saving");
    try {
      const r = await addQuickLogAction({ id: crypto.randomUUID(), log_date: today, slot, name: dish.name.slice(0, 160), kcal: dish.kcal, protein_g: dish.protein_g, carbs_g: dish.carbs_g, fat_g: dish.fat_g });
      setState(r.ok ? "saved" : "error");
    } catch {
      setState("error");
    }
  }

  return (
    <article className={compact ? "space-y-2" : "space-y-2 rounded-xl border border-line bg-surface p-4"} data-testid="menu-dish">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold">{rank ? <span className="mr-1 text-gold">{rank}.</span> : null}{dish.name}</h3>
          <p className="text-xs tabular-nums text-fg-3">{macros}{dish.price ? ` · ${dish.price.replace(/ /g, "\u00a0")}` : ""}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          {hasGoals && <Badge tone={fit.tone}>{t(`menuScan.fit.${fit.key}` as MessageKey)}</Badge>}
          <span className="text-[11px] text-fg-3">{t(`menuScan.confidence.${dish.confidence}` as MessageKey)}</span>
        </div>
      </div>
      {dish.reason && <p className="text-sm text-fg-2">{dish.reason}</p>}
      {!dish.matchesDiet && <p className="text-xs text-warning">{t("menuScan.dietMismatch")}</p>}
      {dish.tweak && <p className="flex gap-1.5 text-sm text-fg-2"><Lightbulb className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden />{dish.tweak}</p>}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        {state === "saved" ? (
          <p role="status" className="flex min-h-11 items-center gap-1 text-sm text-success"><Check className="size-4" aria-hidden />{t("menuScan.logged", { slot: t(`nutrition.slots.${slot}` as MessageKey) })}</p>
        ) : (
          <>
            <Select aria-label={t("menuScan.slotLabel")} value={slot} onChange={(e) => setSlot(e.target.value as MealSlot)} className="w-auto">
              {MEAL_SLOTS.map((s) => <option key={s} value={s}>{t(`nutrition.slots.${s}` as MessageKey)}</option>)}
            </Select>
            <Button type="button" variant={rank === 1 ? "primary" : "secondary"} onClick={() => void log()} loading={state === "saving"}>{t("menuScan.log")}</Button>
          </>
        )}
        {state === "error" && <p role="alert" className="text-xs text-danger">{t("errors.generic")}</p>}
      </div>
    </article>
  );
}
