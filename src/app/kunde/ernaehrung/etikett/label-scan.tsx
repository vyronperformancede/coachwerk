"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Camera, ImageUp, ScanText } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form";
import { NumField, fromNum, toNum } from "@/components/s-nutrition/num-field";
import { labelLooksComplete, parseNutritionLabel, type LabelValues } from "@/lib/nutrition/label-ocr";
import { saveLabelFoodAction } from "@/server/s-nutrition-actions";

type Vals = Record<keyof LabelValues, string>;
const EMPTY: Vals = { kcal: "", protein_g: "", carbs_g: "", sugar_g: "", fat_g: "", fiber_g: "", salt_g: "" };
const FIELDS: { key: keyof LabelValues; label: MessageKey }[] = [
  { key: "kcal", label: "sNutrition.label.kcal" }, { key: "protein_g", label: "sNutrition.label.protein" },
  { key: "carbs_g", label: "sNutrition.label.carbs" }, { key: "sugar_g", label: "sNutrition.label.sugar" },
  { key: "fat_g", label: "sNutrition.label.fat" }, { key: "fiber_g", label: "sNutrition.label.fiber" },
  { key: "salt_g", label: "sNutrition.label.salt" },
];
const LANGS: Record<string, string> = { de: "deu", en: "eng", tr: "tur" };

/** Texterkennung (Tesseract, selbst gehostet unter /ocr) läuft komplett im Browser; das Foto verlässt das Gerät nicht. */
async function recognize(file: File, locale: string, onProgress: (p: number) => void): Promise<string> {
  const { createWorker } = await import("tesseract.js");
  const langs = [...new Set([LANGS[locale] ?? "deu", "eng"])];
  const worker = await createWorker(langs, 1, {
    workerPath: "/ocr/worker.min.js", corePath: "/ocr/core", langPath: "/ocr/lang", gzip: true, workerBlobURL: false,
    logger: (m: { status: string; progress: number }) => { if (m.status === "recognizing text") onProgress(Math.round(m.progress * 100)); },
  });
  try {
    const { data } = await worker.recognize(file);
    return data.text;
  } finally {
    await worker.terminate();
  }
}

export function LabelScan({ locale, manual = false }: { locale: string; manual?: boolean }) {
  const { t } = useT();
  const cam = useRef<HTMLInputElement>(null);
  const pick = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<"idle" | "loading" | "reading" | "done" | "failed">("idle");
  const [pct, setPct] = useState(0);
  const [preview, setPreview] = useState<string | null>(null);
  const [raw, setRaw] = useState("");
  const [complete, setComplete] = useState(false);
  const [showForm, setShowForm] = useState(manual);
  const [vals, setVals] = useState<Vals>(EMPTY);
  const [name, setName] = useState("");
  const [brand, setBrand] = useState("");
  const [unit, setUnit] = useState<"g" | "ml">("g");
  const [serving, setServing] = useState("");
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  async function onFile(file: File | undefined) {
    if (!file) return;
    setSaved(null); setError(null); setPct(0); setPhase("loading");
    setPreview((old) => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(file); });
    try {
      const text = await recognize(file, locale, (p) => { setPhase("reading"); setPct(p); });
      const v = parseNutritionLabel(text);
      setRaw(text);
      setComplete(labelLooksComplete(v));
      setVals(Object.fromEntries(Object.entries(v).map(([k, n]) => [k, fromNum(n)])) as Vals);
      if (/\b(ml|100\s*ml)\b/i.test(text) && !/100\s*g\b/i.test(text)) setUnit("ml");
      setShowForm(true);
      setPhase("done");
    } catch {
      setPhase("failed");
    }
  }

  function save() {
    setError(null);
    start(async () => {
      const kcal = toNum(vals.kcal);
      const r = await saveLabelFoodAction({
        name: name.trim(), brand: brand.trim() || null, unit, kcal: kcal ?? -1,
        protein_g: toNum(vals.protein_g), carbs_g: toNum(vals.carbs_g), sugar_g: toNum(vals.sugar_g), fat_g: toNum(vals.fat_g),
        fiber_g: toNum(vals.fiber_g), salt_g: toNum(vals.salt_g), serving_size: toNum(serving),
      });
      if (r.ok) { setSaved(name.trim()); setShowForm(false); setVals(EMPTY); setName(""); setBrand(""); setServing(""); setPhase("idle"); setPreview(null); }
      else setError(r.error);
    });
  }

  const busy = phase === "loading" || phase === "reading";
  return (
    <div className="space-y-4">
      {saved && (
        <Alert tone="success">
          <span className="flex flex-wrap items-center gap-2" data-testid="label-saved">
            {t("sNutrition.label.saved", { name: saved })}
            <Link href="/kunde/ernaehrung" className="font-semibold underline">{t("sNutrition.label.toDiary")}</Link>
          </span>
        </Alert>
      )}
      <Card data-testid="label-scan">
        <CardHeader title={<span className="flex items-center gap-2"><ScanText className="size-4 text-gold" aria-hidden />{t("sNutrition.label.title")}</span>} description={t("sNutrition.label.privacy")} />
        <CardBody className="space-y-3">
          <input ref={cam} type="file" accept="image/*" capture="environment" className="hidden" data-testid="label-camera" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />
          <input ref={pick} type="file" accept="image/*" className="hidden" data-testid="label-file" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => cam.current?.click()} disabled={busy}><Camera className="size-4" aria-hidden />{phase === "done" ? t("sNutrition.label.again") : t("sNutrition.label.take")}</Button>
            <Button variant="secondary" onClick={() => pick.current?.click()} disabled={busy}><ImageUp className="size-4" aria-hidden />{t("sNutrition.label.choose")}</Button>
            {!showForm && <Button variant="ghost" onClick={() => { setShowForm(true); setRaw(""); setComplete(false); }}>{t("sNutrition.label.manual")}</Button>}
          </div>
          {busy && <p className="text-sm text-fg-2" role="status" aria-live="polite">{phase === "loading" ? t("sNutrition.label.loading") : t("sNutrition.label.reading", { pct })}</p>}
          {phase === "failed" && <Alert tone="danger">{t("sNutrition.label.failed")}</Alert>}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {preview && <img src={preview} alt="" className="max-h-56 w-auto max-w-full rounded-lg border border-line object-contain" />}
        </CardBody>
      </Card>
      {showForm && (
        <Card data-testid="label-form">
          <CardBody className="space-y-4">
            {raw && <Alert tone={complete ? "info" : "warning"}>{complete ? t("sNutrition.label.complete") : t("sNutrition.label.partial")}</Alert>}
            <div className="grid grid-cols-2 items-end gap-3">
              <div className="col-span-2 sm:col-span-1"><Field label={t("sNutrition.label.name")}>{(p) => <Input {...p} value={name} maxLength={160} placeholder={t("sNutrition.label.namePlaceholder")} data-testid="label-name" onChange={(e) => setName(e.target.value)} />}</Field></div>
              <div className="col-span-2 sm:col-span-1"><Field label={t("sNutrition.label.brand")}>{(p) => <Input {...p} value={brand} maxLength={120} onChange={(e) => setBrand(e.target.value)} />}</Field></div>
              <Field label={t("sNutrition.label.unit")}>{(p) => (
                <Select {...p} value={unit} onChange={(e) => setUnit(e.target.value as "g" | "ml")}><option value="g">100 g</option><option value="ml">100 ml</option></Select>
              )}</Field>
              {FIELDS.map((f) => <NumField key={f.key} label={t(f.label)} value={vals[f.key]} testId={`label-${f.key}`} onChange={(v) => setVals((o) => ({ ...o, [f.key]: v }))} />)}
              <NumField label={t("sNutrition.label.serving")} value={serving} onChange={setServing} />
            </div>
            {error && <Alert tone="danger">{t(error as MessageKey)}</Alert>}
            <Button onClick={save} loading={pending} disabled={!name.trim() || toNum(vals.kcal) === null} data-testid="label-save">{t("sNutrition.label.save")}</Button>
            {raw && (
              <details className="text-xs text-fg-3">
                <summary className="cursor-pointer">{t("sNutrition.label.rawText")}</summary>
                <pre className="mt-2 whitespace-pre-wrap break-words">{raw}</pre>
              </details>
            )}
          </CardBody>
        </Card>
      )}
    </div>
  );
}
