"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CameraOff, Check, Lock, RefreshCcw, ScanEye, SwitchCamera, Volume2, VolumeX } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { cn } from "@/components/ui/cn";
import { FormAnalyzer, type FormSnapshot, type FormSummary, type RepResult } from "@/lib/formcheck/analyzer";
import { formCheckSupported, loadPoseLandmarker } from "@/lib/formcheck/landmarker";
import { MOVEMENT_IDS, type FaultId, type MovementId } from "@/lib/formcheck/movements";
import { SKELETON, type Landmark } from "@/lib/formcheck/pose";

type Phase = "setup" | "loading" | "running" | "summary";
type ErrorKey = "denied" | "noCamera" | "unsupported" | "model";

const STORAGE_KEY = "cw-form-check";
const SPEECH_LANG: Record<string, string> = { de: "de-DE", en: "en-US", tr: "tr-TR" };
const GOLD = "#c9a24d";
const WARN = "#f59e0b";

interface WakeLock { release: () => Promise<void> }

/**
 * KI-Formcheck: Kamera → Pose-Erkennung im Browser (MediaPipe, WebAssembly) → Wiederholungen + Technik-Hinweise.
 * Bilder verlassen das Gerät nicht; gespeichert wird nichts außer den Einstellungen (Ansage, Skelett) im Browser.
 */
export function FormCheck({ initialMovement = "squat", fixedMovement = false, onUseReps, onClose }: {
  initialMovement?: MovementId;
  fixedMovement?: boolean;
  /** Im Training: erkannte Wiederholungen in den nächsten offenen Satz übernehmen */
  onUseReps?: (reps: number) => void;
  onClose?: () => void;
}) {
  const { t, locale } = useT();
  const [movement, setMovement] = useState<MovementId>(initialMovement);
  const [phase, setPhase] = useState<Phase>("setup");
  const [error, setError] = useState<ErrorKey | null>(null);
  const [snap, setSnap] = useState<FormSnapshot | null>(null);
  const [summary, setSummary] = useState<FormSummary | null>(null);
  const [toast, setToast] = useState<{ text: string; ok: boolean } | null>(null);
  const [voice, setVoice] = useState(true);
  const [skeletonOnly, setSkeletonOnly] = useState(false);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  // Seitenverhältnis des Kamerabilds (Hochformat am Handy, Querformat am Laptop)
  const [ratio, setRatio] = useState<number | null>(null);

  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const analyzer = useRef<FormAnalyzer | null>(null);
  const raf = useRef<number | null>(null);
  const lastVideoTime = useRef(-1);
  const lastSnap = useRef<FormSnapshot | null>(null);
  const wake = useRef<WakeLock | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const voiceRef = useRef(voice);
  useEffect(() => { voiceRef.current = voice; }, [voice]);

  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as { voice?: boolean; skeletonOnly?: boolean };
      /* eslint-disable react-hooks/set-state-in-effect -- einmaliges Laden aus localStorage nach dem Mounten */
      if (typeof s.voice === "boolean") setVoice(s.voice);
      if (typeof s.skeletonOnly === "boolean") setSkeletonOnly(s.skeletonOnly);
      /* eslint-enable react-hooks/set-state-in-effect */
    } catch { /* ungültige Daten ignorieren */ }
  }, []);
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ voice, skeletonOnly })); } catch { /* privat/voll */ }
  }, [voice, skeletonOnly]);

  const speak = useCallback((text: string) => {
    if (!voiceRef.current || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = SPEECH_LANG[locale] ?? "de-DE";
      u.rate = 1.1;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    } catch { /* Sprachausgabe nicht verfügbar */ }
  }, [locale]);

  const showToast = useCallback((text: string, ok: boolean) => {
    setToast({ text, ok });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2600);
  }, []);

  const onRep = useCallback((r: RepResult) => {
    const first = r.faults[0];
    if (!r.complete) {
      showToast(t("formCheck.partialToast", { fault: t(`formCheck.faults.${first}` as MessageKey) }), false);
      speak(t(`formCheck.cueShort.${first}` as MessageKey));
    } else if (first) {
      showToast(t("formCheck.repFaultToast", { count: r.index, fault: t(`formCheck.faults.${first}` as MessageKey) }), false);
      speak(`${r.index}. ${t(`formCheck.cueShort.${first}` as MessageKey)}`);
    } else {
      showToast(t("formCheck.repCleanToast", { count: r.index }), true);
      speak(String(r.index));
    }
  }, [showToast, speak, t]);

  const stopStream = useCallback(() => {
    if (raf.current !== null) cancelAnimationFrame(raf.current);
    raf.current = null;
    stream.current?.getTracks().forEach((tr) => tr.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    wake.current?.release().catch(() => {});
    wake.current = null;
  }, []);

  useEffect(() => () => {
    stopStream();
    if (toastTimer.current) clearTimeout(toastTimer.current);
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
  }, [stopStream]);

  const draw = useCallback((pose: readonly Landmark[] | null, s: FormSnapshot) => {
    const c = canvas.current, v = video.current;
    if (!c || !v) return;
    if (c.width !== v.videoWidth || c.height !== v.videoHeight) { c.width = v.videoWidth; c.height = v.videoHeight; }
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    if (!pose) return;
    const color = s.liveFaults.length ? WARN : GOLD;
    const lw = Math.max(3, c.width / 180);
    ctx.lineCap = "round";
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    for (const [a, b] of SKELETON) {
      const p = pose[a], q = pose[b];
      if ((p.visibility ?? 1) < 0.3 || (q.visibility ?? 1) < 0.3) continue;
      ctx.beginPath();
      ctx.moveTo(p.x * c.width, p.y * c.height);
      ctx.lineTo(q.x * c.width, q.y * c.height);
      ctx.stroke();
    }
    ctx.fillStyle = "#ffffff";
    for (let i = 11; i < 29; i++) {
      const p = pose[i];
      if (!p || (p.visibility ?? 1) < 0.3) continue;
      ctx.beginPath();
      ctx.arc(p.x * c.width, p.y * c.height, lw * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
  }, []);

  const startCamera = useCallback(async (mode: "user" | "environment") => {
    stopStream();
    const s = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: mode, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
    stream.current = s;
    const v = video.current;
    if (!v) return;
    v.srcObject = s;
    await v.play().catch(() => {});
    const nav = navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<WakeLock> } };
    nav.wakeLock?.request("screen").then((l) => { wake.current = l; }).catch(() => {});
  }, [stopStream]);

  const loop = useCallback(async () => {
    const landmarker = await loadPoseLandmarker();
    const tick = () => {
      const v = video.current, a = analyzer.current;
      if (!v || !a || !stream.current) return;
      if (v.readyState >= 2 && v.currentTime !== lastVideoTime.current && v.videoWidth > 0) {
        lastVideoTime.current = v.currentTime;
        const now = performance.now();
        let pose: Landmark[] | null = null;
        try {
          pose = (landmarker.detectForVideo(v, now).landmarks[0] as Landmark[] | undefined) ?? null;
        } catch { pose = null; }
        const s = a.update(pose, now, v.videoWidth / v.videoHeight);
        draw(pose, s);
        const prev = lastSnap.current;
        if (s.last && s.last !== prev?.last) onRep(s.last);
        if (!prev || prev.status !== s.status || prev.reps !== s.reps || prev.partials !== s.partials || prev.view !== s.view
          || prev.liveFaults.join() !== s.liveFaults.join() || Math.abs(prev.progress - s.progress) > 0.04) {
          lastSnap.current = s;
          setSnap(s);
        }
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }, [draw, onRep]);

  const start = async () => {
    setError(null);
    if (!formCheckSupported()) { setError("unsupported"); return; }
    setPhase("loading");
    analyzer.current = new FormAnalyzer(movement);
    lastSnap.current = null;
    lastVideoTime.current = -1;
    setSnap(null);
    setSummary(null);
    try {
      await startCamera(facing);
    } catch (e) {
      const name = (e as { name?: string })?.name;
      setError(name === "NotAllowedError" || name === "SecurityError" ? "denied" : "noCamera");
      setPhase("setup");
      return;
    }
    try {
      await loadPoseLandmarker();
    } catch {
      stopStream();
      setError("model");
      setPhase("setup");
      return;
    }
    setPhase("running");
    void loop();
  };

  const stop = () => {
    stopStream();
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    setSummary(analyzer.current?.summary() ?? null);
    setPhase("summary");
  };

  const switchCamera = async () => {
    const next = facing === "user" ? "environment" : "user";
    setFacing(next);
    try {
      await startCamera(next);
      lastVideoTime.current = -1;
      void loop();
    } catch {
      setError("noCamera");
    }
  };

  const status = snap?.status ?? "noPose";
  const liveFault = snap?.liveFaults[0] as FaultId | undefined;
  const message = phase === "loading" ? t("formCheck.loading") : liveFault ? t(`formCheck.faults.${liveFault}` as MessageKey) : t(`formCheck.status.${status}` as MessageKey);
  const mirrored = facing === "user";

  return (
    <div className="space-y-4" data-testid="form-check">
      {phase === "setup" && (
        <>
          {!fixedMovement && (
            <fieldset className="space-y-2">
              <legend className="text-sm text-fg-2">{t("formCheck.movementLabel")}</legend>
              <div className="flex flex-wrap gap-2">
                {MOVEMENT_IDS.map((id) => (
                  <button key={id} type="button" aria-pressed={movement === id} onClick={() => setMovement(id)} data-testid={`form-check-movement-${id}`}
                    className={cn("min-h-11 rounded-lg border px-3 text-sm", movement === id ? "border-gold bg-gold/10 text-gold" : "border-line text-fg-2 hover:border-gold/60")}>
                    {t(`formCheck.movements.${id}` as MessageKey)}
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          <div className="flex gap-3 rounded-lg border border-line bg-surface-2 p-3 text-sm">
            <Camera className="mt-0.5 size-5 shrink-0 text-gold" aria-hidden />
            <p>{t(`formCheck.setup.${movement}` as MessageKey)}</p>
          </div>
          <p className="flex gap-2 text-sm text-fg-2"><Lock className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden />{t("formCheck.privacy")}</p>
        </>
      )}

      {error && <Alert tone="danger">{t(`formCheck.errors.${error}` as MessageKey)}</Alert>}

      {/* Kamera-Bühne (bleibt während Laden und Training im DOM, damit das Video-Element bestehen bleibt) */}
      <div className={cn("space-y-2", phase === "loading" || phase === "running" ? "block" : "hidden")}>
        {phase === "running" && (
          <div className="flex items-end justify-between gap-3">
            <div className="flex min-w-0 items-baseline gap-2" data-testid="form-check-reps">
              <span className="text-5xl font-bold tabular-nums leading-none text-gold">{snap?.reps ?? 0}</span>
              <span className="text-sm text-fg-2">{t("formCheck.reps")} · {snap?.cleanReps ?? 0} {t("formCheck.clean")}</span>
            </div>
            {snap?.view && <span className="shrink-0 rounded-full border border-line px-2.5 py-1 text-xs text-fg-2">{t(`formCheck.view.${snap.view}` as MessageKey)}</span>}
          </div>
        )}
        <div className="relative w-full overflow-hidden rounded-xl border border-line bg-black">
          <div className={cn("relative mx-auto", !ratio && "aspect-[3/4] w-full sm:aspect-video")}
            style={{ ...(ratio ? { aspectRatio: ratio, width: `min(100%, calc(68dvh * ${ratio.toFixed(4)}))` } : {}), ...(mirrored ? { transform: "scaleX(-1)" } : {}) }}>
            <video ref={video} playsInline muted aria-hidden onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              if (v.videoWidth && v.videoHeight) setRatio(v.videoWidth / v.videoHeight);
            }} className={cn("absolute inset-0 h-full w-full object-contain", skeletonOnly && "opacity-0")} />
            <canvas ref={canvas} aria-hidden className="absolute inset-0 h-full w-full object-contain" />
          </div>
          {phase === "running" && (
            <>
              <div className="absolute bottom-3 right-3 top-3 w-2.5 overflow-hidden rounded-full bg-white/20" role="meter" aria-label={t("formCheck.depthMeter")}
                aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((snap?.progress ?? 0) * 100)}>
                <div className="absolute inset-x-0 bottom-0 rounded-full bg-gold transition-[height] duration-100" style={{ height: `${Math.round((snap?.progress ?? 0) * 100)}%` }} />
              </div>
              {toast && (
                <div className={cn("absolute inset-x-3 top-3 mx-auto w-fit max-w-[calc(100%-2.5rem)] rounded-lg px-3 py-1.5 text-center text-sm font-medium shadow-lg",
                  toast.ok ? "bg-emerald-600 text-white" : "bg-amber-500 text-black")} data-testid="form-check-toast">
                  {toast.text}
                </div>
              )}
            </>
          )}
        </div>
        <p role="status" aria-live="polite" className={cn("rounded-lg px-4 py-2.5 text-center text-sm font-medium",
          liveFault ? "bg-amber-500 text-black" : "bg-surface-2 text-fg")} data-testid="form-check-status">
          {message}
        </p>
      </div>

      {phase === "loading" && <p className="text-xs text-fg-3">{t("formCheck.loadingHint")}</p>}

      {(phase === "setup" || phase === "loading" || phase === "running") && (
        <div className="flex flex-wrap gap-2">
          {phase === "running" ? (
            <Button onClick={stop} data-testid="form-check-stop"><CameraOff className="size-4" aria-hidden />{t("formCheck.stop")}</Button>
          ) : (
            <Button onClick={start} disabled={phase === "loading"} data-testid="form-check-start">
              <ScanEye className="size-4" aria-hidden />{phase === "loading" ? t("formCheck.starting") : t("formCheck.start")}
            </Button>
          )}
          {phase === "running" && (
            <Button variant="secondary" onClick={switchCamera} aria-label={t("formCheck.switchCamera")}><SwitchCamera className="size-4" aria-hidden /></Button>
          )}
          <Button variant="secondary" aria-pressed={voice} onClick={() => setVoice((v) => !v)}>
            {voice ? <Volume2 className="size-4" aria-hidden /> : <VolumeX className="size-4" aria-hidden />}{t("formCheck.voice")}
          </Button>
          <Button variant="secondary" aria-pressed={skeletonOnly} onClick={() => setSkeletonOnly((v) => !v)}>
            {skeletonOnly && <Check className="size-4" aria-hidden />}{t("formCheck.skeletonOnly")}
          </Button>
        </div>
      )}

      {phase === "summary" && summary && (
        <div className="space-y-4" data-testid="form-check-summary">
          <div className="rounded-xl border border-line bg-surface-2 p-4">
            <p className="text-sm text-fg-2">{t(`formCheck.movements.${movement}` as MessageKey)}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{t("formCheck.summary.reps", { count: summary.reps, clean: summary.cleanReps })}</p>
            {summary.partials > 0 && <p className="text-sm text-fg-2">{t("formCheck.summary.partials", { count: summary.partials })}</p>}
          </div>
          {summary.reps === 0 && summary.partials === 0 ? (
            <Alert tone="info">{t("formCheck.summary.none")}</Alert>
          ) : Object.keys(summary.faults).length === 0 ? (
            <Alert tone="success">{t("formCheck.summary.allClean")}</Alert>
          ) : (
            <div>
              <h3 className="mb-2 text-sm font-semibold">{t("formCheck.summary.hints")}</h3>
              <ul className="space-y-2">
                {(Object.entries(summary.faults) as [FaultId, number][]).sort((a, b) => b[1] - a[1]).map(([f, n]) => (
                  <li key={f} className="flex items-start gap-3 rounded-lg border border-line p-3 text-sm">
                    <span className="shrink-0 rounded bg-amber-500/15 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-amber-400">{t("formCheck.summary.times", { count: n })}</span>
                    <span className="min-w-0">{t(`formCheck.faults.${f}` as MessageKey)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {onUseReps && summary.reps > 0 && (
              <Button onClick={() => onUseReps(summary.reps)} data-testid="form-check-use"><Check className="size-4" aria-hidden />{t("formCheck.summary.useReps", { count: summary.reps })}</Button>
            )}
            <Button variant="secondary" onClick={start}><RefreshCcw className="size-4" aria-hidden />{t("formCheck.summary.again")}</Button>
            {onClose && <Button variant="ghost" onClick={onClose}>{t("formCheck.summary.close")}</Button>}
          </div>
        </div>
      )}

      <p className="text-xs text-fg-3">{t("formCheck.disclaimer")}</p>
    </div>
  );
}
