"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, Pause, Play, RotateCcw, Share2 } from "lucide-react";
import { useT } from "@/i18n/client";
import { brand } from "@/config/brand";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Checkbox, Field, Select } from "@/components/ui/form";
import { Alert } from "@/components/ui/feedback";
import { pickVideoMime } from "@/lib/social-post-reel";
import { WEEK_STATS, type WeekStat } from "@/lib/progress/week-recap";
import { drawFrame, loadImage, recordVideo, VIDEO_H, VIDEO_W, videoSeconds, type VideoData, type VideoStat } from "@/lib/progress/week-recap-video";

interface Texts { kicker: string; title: string; titleName: string | null; range: string; outroTitle: string; outroText: string }
interface BrandInfo { logo: string; accent: string; name: string; link: string | null; linkHint: string }

/**
 * Vorschau (läuft sofort ab), Auswahl der Kennzahlen und Speichern/Teilen des Wochen-Videos.
 * Das Video wird im Browser gezeichnet und aufgenommen; nichts verlässt das Gerät, außer die Person teilt es.
 */
export function WeekVideoBuilder({ week, weeks, stats, initial, max, firstName, texts, brandInfo }: {
  week: string; weeks: { value: string; label: string }[]; stats: VideoStat[]; initial: WeekStat[]; max: number;
  firstName: string | null; texts: Texts; brandInfo: BrandInfo;
}) {
  const { t, locale } = useT();
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [picked, setPicked] = useState<WeekStat[]>(initial);
  const [showName, setShowName] = useState(false);
  const [showLink, setShowLink] = useState(Boolean(brandInfo.link));
  const [logo, setLogo] = useState<{ img: HTMLImageElement; ratio: number } | null>(null);
  const [font, setFont] = useState("system-ui, sans-serif");
  const [playing, setPlaying] = useState(true);
  const [time, setTime] = useState(0);
  const [progress, setProgress] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [mime, setMime] = useState<string | null | undefined>(undefined);
  const timeRef = useRef(0);

  useEffect(() => {
    let alive = true;
    void (async () => {
      await document.fonts?.ready;
      if (!alive) return;
      setMime(pickVideoMime());
      setFont(getComputedStyle(document.body).fontFamily || "system-ui, sans-serif");
      const img = (await loadImage(brandInfo.logo)) ?? (brandInfo.logo !== "/branding/header-700.webp" ? await loadImage("/branding/header-700.webp") : null);
      if (alive && img) setLogo({ img, ratio: img.naturalWidth / Math.max(1, img.naturalHeight) });
    })();
    return () => { alive = false; };
  }, [brandInfo.logo]);

  const data: VideoData = useMemo(() => ({
    locale,
    kicker: texts.kicker,
    title: showName && texts.titleName ? texts.titleName : texts.title,
    range: texts.range,
    stats: WEEK_STATS.filter((k) => picked.includes(k)).map((k) => stats.find((s) => s.key === k)!).filter(Boolean),
    outroTitle: texts.outroTitle,
    outroText: texts.outroText,
    footer: showLink && brandInfo.link ? brandInfo.link : brandInfo.name,
    accent: brandInfo.accent,
    logo: logo?.img ?? null,
    logoRatio: logo?.ratio ?? 3,
    font,
  }), [locale, texts, showName, picked, stats, showLink, brandInfo, logo, font]);
  const total = videoSeconds(data);
  const recording = progress !== null;

  // Wiedergabe der Vorschau (während der Aufnahme zeichnet recordVideo selbst)
  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx || recording) return;
    if (!playing) { drawFrame(ctx, data, timeRef.current); return; }
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      timeRef.current = Math.min(total, timeRef.current + (now - last) / 1000);
      last = now;
      drawFrame(ctx, data, timeRef.current);
      setTime(timeRef.current);
      if (timeRef.current >= total) { setPlaying(false); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [data, playing, total, recording]);

  const restart = () => { timeRef.current = 0; setTime(0); setPlaying(true); };
  const toggle = (k: WeekStat) => {
    setPicked((cur) => cur.includes(k) ? cur.filter((x) => x !== k) : cur.length >= max ? cur : [...cur, k]);
    restart();
  };

  function download(file: File) {
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  async function run(mode: "share" | "download") {
    const canvas = canvasRef.current;
    if (!canvas || !mime) return;
    setNotice(null);
    setPlaying(false);
    setProgress(0);
    try {
      const blob = await recordVideo(canvas, data, mime, setProgress);
      const ext = mime.startsWith("video/mp4") ? "mp4" : "webm";
      const file = new File([blob], `${brand.shortName.toLowerCase()}-${t("weekRecap.fileName")}-${week}.${ext}`, { type: blob.type });
      if (mode === "share" && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], text: t("weekRecap.shareText", { product: brandInfo.name }) }).catch((e: unknown) => {
          if ((e as Error)?.name !== "AbortError") throw e;
        });
      } else {
        if (mode === "share") setNotice(t("weekRecap.shareFallback"));
        download(file);
      }
    } catch {
      setNotice(t("weekRecap.failed"));
    } finally {
      timeRef.current = total;
      setTime(total);
      setProgress(null);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)]">
      <figure className="space-y-3 lg:sticky lg:top-6 lg:order-2 lg:self-start" data-testid="generator-preview">
        <div className="mx-auto max-w-[230px] sm:max-w-[300px]">
          <canvas ref={canvasRef} width={VIDEO_W} height={VIDEO_H} role="img" aria-label={t("weekRecap.previewLabel")}
            className="h-auto w-full rounded-xl border border-line bg-black" data-testid="week-video-canvas" />
          <div className="mt-2 h-1 overflow-hidden rounded bg-line" aria-hidden>
            <div className="h-full bg-gold" style={{ width: `${Math.round(((recording ? progress! : time / Math.max(total, 0.01))) * 100)}%` }} />
          </div>
        </div>
        <div className="flex justify-center gap-2">
          {playing ? (
            <Button variant="secondary" size="sm" onClick={() => setPlaying(false)} disabled={recording} data-testid="week-video-pause">
              <Pause className="size-4" aria-hidden /> {t("weekRecap.pause")}
            </Button>
          ) : time >= total ? (
            <Button variant="secondary" size="sm" onClick={restart} disabled={recording} data-testid="week-video-replay">
              <RotateCcw className="size-4" aria-hidden /> {t("weekRecap.replay")}
            </Button>
          ) : (
            <Button variant="secondary" size="sm" onClick={() => setPlaying(true)} disabled={recording} data-testid="week-video-play">
              <Play className="size-4" aria-hidden /> {t("weekRecap.play")}
            </Button>
          )}
        </div>
      </figure>

      <Card className="lg:order-1">
        <CardBody className="space-y-5">
          <Field label={t("weekRecap.week")}>
            {(p) => (
              <Select {...p} value={week} disabled={recording} onChange={(e) => router.replace(`/kunde/wochenvideo?woche=${e.target.value}`, { scroll: false })} data-testid="week-select">
                {weeks.map((w) => <option key={w.value} value={w.value}>{w.label}</option>)}
              </Select>
            )}
          </Field>

          <fieldset>
            <legend className="text-sm font-medium">{t("weekRecap.statsLabel")}</legend>
            <p className="mt-1 text-xs text-fg-3">{t("weekRecap.statsHint", { max })}</p>
            {stats.length === 0 ? (
              <Alert tone="info" className="mt-2">{t("weekRecap.noData")}</Alert>
            ) : (
              <div className="mt-2 divide-y divide-line">
                {stats.map((s) => {
                  const value = `${new Intl.NumberFormat(locale, { minimumFractionDigits: s.digits, maximumFractionDigits: s.digits }).format(Math.abs(s.value))}`;
                  const sign = s.signed ? (s.value < 0 ? "−" : "+") : "";
                  return (
                    <Checkbox key={s.key} name="stat" value={s.key} checked={picked.includes(s.key)} onChange={() => toggle(s.key)}
                      disabled={recording || (!picked.includes(s.key) && picked.length >= max)} data-testid={`week-stat-${s.key}`}
                      label={<span className="flex w-full flex-wrap justify-between gap-2"><span>{s.label}</span><span className="font-semibold text-gold">{sign}{value}{s.unit ? ` ${s.unit}` : ""}</span></span>} />
                  );
                })}
              </div>
            )}
          </fieldset>

          <fieldset className="border-t border-line pt-3">
            <legend className="sr-only">{t("progress.share.optionsLabel")}</legend>
            {firstName && <Checkbox checked={showName} disabled={recording} onChange={(e) => { setShowName(e.target.checked); restart(); }} label={t("weekRecap.showName")} data-testid="week-name" />}
            {brandInfo.link && (
              <Checkbox checked={showLink} disabled={recording} onChange={(e) => { setShowLink(e.target.checked); restart(); }} data-testid="week-link"
                label={<span>{t("weekRecap.showLink")}<span className="block text-xs text-fg-3">{brandInfo.linkHint}</span></span>} />
            )}
          </fieldset>

          <p className="text-xs text-fg-3">{t("weekRecap.privacy")}</p>
          {mime === null && <Alert tone="info">{t("weekRecap.unsupported")}</Alert>}
          {recording && (
            <p role="status" className="text-sm text-fg-2" data-testid="week-video-progress">
              {t("weekRecap.rendering", { percent: Math.round(progress! * 100) })}
              <span className="block text-xs text-fg-3">{t("weekRecap.renderHint", { seconds: Math.ceil(total) })}</span>
            </p>
          )}
          {notice && <p role="status" className="text-sm text-fg-2">{notice}</p>}
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => run("share")} loading={recording} disabled={!mime || picked.length === 0} data-testid="week-video-share">
              <Share2 className="size-4" aria-hidden /> {t("weekRecap.share")}
            </Button>
            <Button variant="secondary" onClick={() => run("download")} disabled={!mime || recording || picked.length === 0} data-testid="week-video-download">
              <Download className="size-4" aria-hidden /> {t("weekRecap.download")}
            </Button>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
