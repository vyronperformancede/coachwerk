"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Share2 } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { brand } from "@/config/brand";
import { pickVideoMime } from "@/lib/social-post-reel";
import { drawTimelapse, recordTimelapse, timelapseSeconds, TL_H, TL_SPEEDS, TL_W, type TimelapseFrame, type TimelapseSpeed } from "@/lib/progress/timelapse";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Checkbox, Field, Select } from "@/components/ui/form";
import { Alert } from "@/components/ui/feedback";

interface Photo { fileId: string; view: string; date: string; label: string }
const VIEWS = ["front", "side", "back"] as const;

export function TimelapseBuilder({ photos, accent, brandName }: { photos: Photo[]; accent: string; brandName: string }) {
  const { t } = useT();
  const counts = useMemo(() => Object.fromEntries(VIEWS.map((v) => [v, photos.filter((p) => p.view === v).length])), [photos]);
  const [view, setView] = useState<(typeof VIEWS)[number]>(() => VIEWS.reduce((best, v) => (counts[v] > counts[best] ? v : best), "front" as (typeof VIEWS)[number]));
  const [speed, setSpeed] = useState<TimelapseSpeed>("normal");
  const [dates, setDates] = useState(true);
  const [frames, setFrames] = useState<TimelapseFrame[]>([]);
  const [progress, setProgress] = useState<number | null>(null);
  const [notice, setNotice] = useState<MessageKey | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [mime, setMime] = useState<string | null>(null);
  useEffect(() => { setMime(pickVideoMime()); }, []); // eslint-disable-line react-hooks/set-state-in-effect -- nur im Browser bekannt
  const list = useMemo(() => photos.filter((p) => p.view === view), [photos, view]);
  const per = TL_SPEEDS[speed];

  // Bilder der gewählten Ansicht laden
  useEffect(() => {
    let off = false;
    Promise.all(list.map(async (p) => {
      const res = await fetch(`/api/files/${p.fileId}`);
      if (!res.ok) return null;
      return { img: await createImageBitmap(await res.blob()), label: p.label } as TimelapseFrame;
    })).then((r) => { if (!off) setFrames(r.filter((x): x is TimelapseFrame => !!x)); }).catch(() => { if (!off) setFrames([]); });
    return () => { off = true; };
  }, [list]);

  // Vorschau in Endlosschleife
  useEffect(() => {
    const c = canvasRef.current, ctx = c?.getContext("2d");
    if (!ctx || frames.length < 2) return;
    const total = timelapseSeconds(frames.length, per);
    const start = performance.now();
    let raf = 0;
    const tick = () => {
      drawTimelapse(ctx, frames, ((performance.now() - start) / 1000) % total, per, { dates, accent, brand: brandName });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [frames, per, dates, accent, brandName]);

  async function run(mode: "share" | "download") {
    if (!mime || frames.length < 2) return;
    setNotice(null); setProgress(0);
    try {
      const blob = await recordTimelapse(frames, per, mime, { dates, accent, brand: brandName }, (p) => setProgress(Math.round(p * 100)));
      const file = new File([blob], `${brand.shortName.toLowerCase()}-timelapse-${view}.${mime.startsWith("video/mp4") ? "mp4" : "webm"}`, { type: blob.type });
      if (mode === "share" && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file] }).catch((e: unknown) => { if ((e as Error)?.name !== "AbortError") throw e; });
      } else {
        const url = URL.createObjectURL(file);
        const a = document.createElement("a");
        a.href = url; a.download = file.name; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      }
    } catch {
      setNotice("everyday.timelapse.failed");
    } finally {
      setProgress(null);
    }
  }

  const enough = list.length >= 2;
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)]">
      <figure className="space-y-3 lg:sticky lg:top-6 lg:order-2 lg:self-start" data-testid="generator-preview">
        <div className="mx-auto max-w-[260px] sm:max-w-[320px]">
          {enough
            ? <canvas ref={canvasRef} width={TL_W} height={TL_H} className="h-auto w-full rounded-xl border border-line bg-black" data-testid="timelapse-canvas" />
            : <div className="grid aspect-[4/5] place-items-center rounded-xl border border-dashed border-line p-6 text-center text-sm text-fg-2">{t("everyday.timelapse.tooFew")}</div>}
        </div>
      </figure>
      <Card className="lg:order-1">
        <CardBody className="space-y-4">
          <Field label={t("everyday.timelapse.view")}>
            {(f) => (
              <Select {...f} value={view} onChange={(e) => setView(e.target.value as typeof view)} data-testid="timelapse-view">
                {VIEWS.map((v) => <option key={v} value={v}>{t(`progress.photos.views.${v}`)} · {t("everyday.timelapse.photos", { n: counts[v] })}</option>)}
              </Select>
            )}
          </Field>
          <Field label={t("everyday.timelapse.speed")}>
            {(f) => (
              <Select {...f} value={speed} onChange={(e) => setSpeed(e.target.value as TimelapseSpeed)}>
                {(Object.keys(TL_SPEEDS) as TimelapseSpeed[]).map((s) => <option key={s} value={s}>{t(`everyday.timelapse.speeds.${s}`)}</option>)}
              </Select>
            )}
          </Field>
          <Checkbox label={t("everyday.timelapse.dates")} checked={dates} onChange={(e) => setDates(e.target.checked)} />
          {!mime && <Alert tone="info">{t("everyday.timelapse.unsupported")}</Alert>}
          {notice && <Alert tone="warning">{t(notice)}</Alert>}
          {progress != null && <p className="text-sm text-gold" role="status">{t("everyday.timelapse.creating", { n: progress })}</p>}
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => run("share")} disabled={!enough || !mime || progress != null} data-testid="timelapse-share"><Share2 className="size-4" aria-hidden />{t("everyday.timelapse.share")}</Button>
            <Button variant="secondary" onClick={() => run("download")} disabled={!enough || !mime || progress != null}><Download className="size-4" aria-hidden />{t("everyday.timelapse.download")}</Button>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
