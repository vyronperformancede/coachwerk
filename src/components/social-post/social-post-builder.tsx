"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Clapperboard, Copy, Download } from "lucide-react";
import { useT } from "@/i18n/client";
import type { Locale } from "@/i18n/config";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { SOCIAL_FORMATS, slideFileName, type SocialFormat, type SocialSlide } from "@/lib/social-post";
import { pickVideoMime, renderReel, REEL_SECONDS_PER_SLIDE } from "@/lib/social-post-reel";

const LANGS: Locale[] = ["de", "en", "tr"];
const LANG_LABEL: Record<Locale, string> = { de: "Deutsch", en: "English", tr: "Türkçe" };

export interface BuilderPhoto { id: string; fileId: string; date: string; label: string }

/** Erfolgspost zusammenstellen: Format, Sprache, Fotos, Vorschau aller Folien, Download, Reel und Textvorschlag. */
export function SocialPostBuilder({ clientId, slides, photos, hasName, from, to, uiLocale, captions }: {
  clientId: string; slides: SocialSlide[]; photos: BuilderPhoto[]; hasName: boolean; from: string; to: string;
  uiLocale: Locale; captions: Record<Locale, string>;
}) {
  const { t } = useT();
  const router = useRouter();
  const [format, setFormat] = useState<SocialFormat>("post");
  const [lang, setLang] = useState<Locale>(uiLocale);
  const [before, setBefore] = useState(photos[0]?.id ?? "");
  const [after, setAfter] = useState(photos[photos.length - 1]?.id ?? "");
  const [showName, setShowName] = useState(true);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reel, setReel] = useState<{ url: string; ext: string } | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const reelRef = useRef<string | null>(null);

  const srcFor = useMemo(() => (slide: SocialSlide, f: SocialFormat) => {
    const qs = new URLSearchParams({ f, slide, lang, from });
    if (before) qs.set("before", before);
    if (after) qs.set("after", after);
    if (!showName) qs.set("name", "0");
    return `/app/kunden/${clientId}/erfolgspost/bild?${qs}`;
  }, [clientId, lang, from, before, after, showName]);

  async function downloadUrl(url: string, name: string) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(String(res.status));
    const blob = await res.blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  async function downloadAll() {
    setBusy(true);
    setNotice(null);
    try {
      for (const [i, s] of slides.entries()) await downloadUrl(srcFor(s, format), slideFileName(i, s, format));
    } catch {
      setNotice(t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  async function makeReel() {
    setBusy(true);
    setNotice(null);
    setProgress(0);
    try {
      const mime = pickVideoMime();
      if (!mime) throw new Error("unsupported");
      const blob = await renderReel(slides.map((s) => srcFor(s, "story")), mime, (p) => setProgress(Math.round(p * 100)));
      if (reelRef.current) URL.revokeObjectURL(reelRef.current);
      const url = URL.createObjectURL(blob);
      reelRef.current = url;
      setReel({ url, ext: mime.startsWith("video/mp4") ? "mp4" : "webm" });
    } catch {
      setNotice(t("socialPost.coach.builder.reelFailed"));
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  async function copyCaption() {
    try {
      await navigator.clipboard.writeText(captions[lang]);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setNotice(t("errors.generic"));
    }
  }

  const { width, height } = SOCIAL_FORMATS[format];
  const photoSelect = (value: string, onChange: (v: string) => void, label: string, testId: string) => (
    <Field label={label}>
      {(p) => (
        <Select {...p} value={value} onChange={(e) => onChange(e.target.value)} data-testid={testId}>
          {photos.map((ph) => <option key={ph.id} value={ph.id}>{ph.label}</option>)}
        </Select>
      )}
    </Field>
  );

  return (
    <div className="space-y-6">
      <section aria-labelledby="social-slides" data-testid="generator-preview">
        <h3 id="social-slides" className="mb-3 text-sm font-medium">{t("socialPost.coach.builder.slides")}</h3>
        <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5" data-testid="social-slides">
          {slides.map((s, i) => {
            const src = srcFor(s, format);
            const slideName = t(`socialPost.coach.builder.slideNames.${s}` as MessageKey);
            return (
              <li key={s} className="min-w-0 space-y-2">
                {/* eslint-disable-next-line @next/next/no-img-element -- serverseitig erzeugtes PNG */}
                <img key={src} src={src} alt={t("socialPost.coach.builder.slideAlt", { index: i + 1, name: slideName })} width={width} height={height} loading="lazy"
                  className="h-auto w-full rounded-lg border border-line bg-black" data-testid={`social-slide-${s}`} />
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate text-fg-2">{i + 1}. {slideName}</span>
                  <a href={src} download={slideFileName(i, s, format)} className="inline-flex min-h-9 items-center gap-1 text-gold hover:underline">
                    <Download className="size-3.5" aria-hidden />{t("socialPost.coach.builder.download")}
                  </a>
                </div>
              </li>
            );
          })}
        </ul>
        {slides.length > 1 && <p className="mt-2 text-xs text-fg-3">{t("socialPost.coach.builder.carouselHint")}</p>}
      </section>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label={t("socialPost.coach.builder.format")}>
          {(p) => (
            <Select {...p} value={format} onChange={(e) => setFormat(e.target.value as SocialFormat)} data-testid="social-format">
              {(Object.keys(SOCIAL_FORMATS) as SocialFormat[]).map((f) => <option key={f} value={f}>{t(`socialPost.coach.builder.formats.${f}` as MessageKey)}</option>)}
            </Select>
          )}
        </Field>
        <Field label={t("socialPost.coach.builder.language")}>
          {(p) => (
            <Select {...p} value={lang} onChange={(e) => setLang(e.target.value as Locale)} data-testid="social-lang">
              {LANGS.map((l) => <option key={l} value={l} lang={l}>{LANG_LABEL[l]}</option>)}
            </Select>
          )}
        </Field>
        <Field label={t("socialPost.coach.builder.from")}>
          {(p) => (
            <Input {...p} type="date" defaultValue={from} max={to} data-testid="social-from"
              onBlur={(e) => { if (e.target.value && e.target.value !== from) router.replace(`?from=${e.target.value}`, { scroll: false }); }} />
          )}
        </Field>
        {hasName && (
          <div className="flex items-end">
            <Checkbox checked={showName} onChange={(e) => setShowName(e.target.checked)} label={t("socialPost.coach.builder.showName")} data-testid="social-name" />
          </div>
        )}
      </div>

      {slides.includes("beforeAfter") ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {photoSelect(before, setBefore, t("socialPost.coach.builder.before"), "social-before")}
          {photoSelect(after, setAfter, t("socialPost.coach.builder.after"), "social-after")}
          <p className="text-xs text-fg-3 sm:col-span-2">{t("socialPost.coach.builder.photoHint")}</p>
        </div>
      ) : null}


      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={downloadAll} disabled={busy} data-testid="social-download-all">
          <Download className="size-4" aria-hidden /> {t("socialPost.coach.builder.downloadAll")}
        </Button>
        <Button variant="secondary" onClick={makeReel} disabled={busy} data-testid="social-reel">
          <Clapperboard className="size-4" aria-hidden /> {t("socialPost.coach.builder.reel")}
        </Button>
        {progress !== null && <span role="status" className="text-sm text-fg-2">{t("socialPost.coach.builder.reelWorking", { pct: progress })}</span>}
      </div>
      <p className="-mt-4 text-xs text-fg-3">{t("socialPost.coach.builder.reelHint", { seconds: Math.round(slides.length * REEL_SECONDS_PER_SLIDE) })}</p>
      {notice && <p role="alert" className="text-sm text-danger">{notice}</p>}
      {reel && (
        <div className="space-y-2" data-testid="social-reel-result">
          <video src={reel.url} controls muted playsInline className="mx-auto max-h-[480px] rounded-lg border border-line bg-black" />
          <a href={reel.url} download={`erfolgspost-reel.${reel.ext}`} className="inline-flex min-h-11 items-center gap-2 text-sm text-gold hover:underline" data-testid="social-reel-download">
            <Download className="size-4" aria-hidden />{t("socialPost.coach.builder.reelDownload")}
          </a>
        </div>
      )}

      <Field label={t("socialPost.coach.builder.caption")}>
        {(p) => <Textarea {...p} readOnly rows={14} value={captions[lang]} lang={lang} data-testid="social-caption" />}
      </Field>
      <Button variant="secondary" onClick={copyCaption} data-testid="social-copy">
        <Copy className="size-4" aria-hidden /> {copied ? t("socialPost.coach.builder.copied") : t("socialPost.coach.builder.copy")}
      </Button>
    </div>
  );
}
