"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, RefreshCw, SwitchCamera } from "lucide-react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";

const TIMERS = [0, 3, 5, 10] as const;

/**
 * Kamera mit „Geister“-Vorlage: Das letzte Foto der gewählten Ansicht liegt halb durchsichtig über dem
 * Live-Bild, damit Pose, Abstand und Ausschnitt gleich bleiben. Das Kamerabild verlässt das Gerät nicht;
 * erst das bestätigte Foto wird an `onCapture` übergeben (Upload wie bei jedem Fortschrittsfoto).
 */
export function PoseCamera({ guideSrc, onCapture, busy }: { guideSrc: string | null; onCapture: (file: File) => void; busy: boolean }) {
  const { t } = useT();
  const videoRef = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [error, setError] = useState(false);
  const [aspect, setAspect] = useState(3 / 4);
  const [opacity, setOpacity] = useState(40);
  const [showGuide, setShowGuide] = useState(true);
  const [timer, setTimer] = useState<(typeof TIMERS)[number]>(5);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [shot, setShot] = useState<{ blob: Blob; url: string } | null>(null);

  const stop = useCallback(() => { stream.current?.getTracks().forEach((tr) => tr.stop()); stream.current = null; }, []);

  useEffect(() => {
    if (shot) return;
    let cancelled = false;
    (async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1920 } }, audio: false });
        if (cancelled) { s.getTracks().forEach((tr) => tr.stop()); return; }
        stop();
        stream.current = s;
        const v = videoRef.current;
        if (v) { v.srcObject = s; await v.play().catch(() => {}); }
        setError(false);
      } catch {
        if (!cancelled) setError(true);
      }
    })();
    return () => { cancelled = true; };
  }, [facing, shot, stop]);
  useEffect(() => () => stop(), [stop]);
  useEffect(() => () => { if (shot) URL.revokeObjectURL(shot.url); }, [shot]);

  const take = useCallback(() => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext("2d")?.drawImage(v, 0, 0, c.width, c.height);
    c.toBlob((b) => {
      if (!b) return;
      stop();
      setShot({ blob: b, url: URL.createObjectURL(b) });
    }, "image/jpeg", 0.9);
  }, [stop]);

  // Selbstauslöser
  useEffect(() => {
    if (countdown === null) return;
    if ("vibrate" in navigator) navigator.vibrate?.(60);
    const id = setTimeout(() => {
      if (countdown <= 1) { setCountdown(null); take(); } else setCountdown(countdown - 1);
    }, 1000);
    return () => clearTimeout(id);
  }, [countdown, take]);

  if (error) return <p role="alert" className="text-sm text-warning">{t("trainingTools.ghost.noCamera")}</p>;

  return (
    <div className="space-y-3" data-testid="pose-camera">
      <p className="text-sm text-fg-2">{guideSrc ? t("trainingTools.ghost.lead") : t("trainingTools.ghost.noPrevious")}</p>
      <div className="relative mx-auto w-full max-w-sm overflow-hidden rounded-xl border border-line bg-black" style={{ aspectRatio: String(aspect) }}>
        {shot ? (
          // eslint-disable-next-line @next/next/no-img-element -- lokale Vorschau (Blob-URL)
          <img src={shot.url} alt={t("trainingTools.ghost.capture")} className="absolute inset-0 size-full object-contain" />
        ) : (
          <>
            <video ref={videoRef} playsInline muted autoPlay className="absolute inset-0 size-full object-contain"
              onLoadedMetadata={(e) => { const v = e.currentTarget; if (v.videoWidth && v.videoHeight) setAspect(v.videoWidth / v.videoHeight); }} />
            {guideSrc && showGuide && (
              // eslint-disable-next-line @next/next/no-img-element -- privates Bild über kurzlebige Signed URL
              <img src={guideSrc} alt="" aria-hidden className="pointer-events-none absolute inset-0 size-full object-contain" style={{ opacity: opacity / 100 }} />
            )}
            {countdown !== null && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/30" role="status" aria-live="assertive">
                <span className="text-8xl font-bold text-white tabular-nums drop-shadow">{countdown}</span>
                <span className="sr-only">{t("trainingTools.ghost.countdown", { seconds: countdown })}</span>
              </div>
            )}
          </>
        )}
      </div>

      {shot ? (
        <div className="flex flex-wrap justify-center gap-2">
          <Button variant="secondary" onClick={() => setShot(null)} disabled={busy}><RefreshCw className="size-4" aria-hidden />{t("trainingTools.ghost.retake")}</Button>
          <Button data-testid="pose-save" loading={busy} onClick={() => onCapture(new File([shot.blob], "fortschritt.jpg", { type: "image/jpeg" }))}>{t("trainingTools.ghost.save")}</Button>
        </div>
      ) : (
        <>
          {guideSrc && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input type="checkbox" checked={showGuide} onChange={(e) => setShowGuide(e.target.checked)} className="size-5 accent-[var(--cw-accent)]" />
                {t("trainingTools.ghost.overlay")}
              </label>
              <label className="block min-w-0 space-y-1 text-sm">
                <span className="text-fg-2">{t("trainingTools.ghost.opacity")} ({opacity} %)</span>
                <input type="range" min={10} max={80} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} className="w-full accent-[var(--cw-accent)]" disabled={!showGuide} />
              </label>
            </div>
          )}
          <fieldset className="space-y-1">
            <legend className="text-sm text-fg-2">{t("trainingTools.ghost.selfTimer")}</legend>
            <div className="flex flex-wrap gap-2">
              {TIMERS.map((s) => (
                <button key={s} type="button" aria-pressed={timer === s} onClick={() => setTimer(s)}
                  className={cn("min-h-11 min-w-14 rounded-lg border px-3 text-sm", timer === s ? "border-gold bg-gold/15 text-gold" : "border-line")}>
                  {s === 0 ? t("trainingTools.ghost.timerOff") : t("trainingTools.ghost.timerSeconds", { seconds: s })}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="secondary" aria-label={t("trainingTools.ghost.switchCamera")} onClick={() => setFacing((f) => (f === "user" ? "environment" : "user"))}>
              <SwitchCamera className="size-4" aria-hidden />
            </Button>
            <Button size="lg" data-testid="pose-capture" disabled={countdown !== null} onClick={() => (timer ? setCountdown(timer) : take())}>
              <Camera className="size-5" aria-hidden />{t("trainingTools.ghost.capture")}
            </Button>
          </div>
          <p className="text-xs text-fg-3">{t("trainingTools.ghost.tips")}</p>
        </>
      )}
      <p className="text-xs text-fg-3">{t("trainingTools.ghost.privacy")}</p>
    </div>
  );
}
