"use client";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Camera, CameraOff, Trash2 } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { formatDate } from "@/i18n/format";
import { formCheckSupported, loadPoseLandmarker } from "@/lib/formcheck/landmarker";
import { SKELETON, type Landmark } from "@/lib/formcheck/pose";
import { measurePose, postureFixes, summarizePosture, type PostureMetric, type PostureResult, type PostureView } from "@/lib/everyday/posture";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { deletePostureAction, savePostureAction } from "../actions";

type Phase = "idle" | "loading" | "live" | "countdown" | "measuring" | "result";
const GOLD = "#d4af37";
const COUNTDOWN = 5;
const MEASURE_MS = 1800;
const DEG: PostureMetric[] = ["shoulderTilt", "hipTilt"];

export interface PostureRow { id: string; view: string; score: number; created_at: string; shoulder_tilt: number | null; hip_tilt: number | null; head_shift: number | null; head_forward: number | null; shoulder_forward: number | null }

const LEVEL_CLASS = { ok: "text-success", mild: "text-gold", strong: "text-danger" } as const;

/** Wert mit Richtung als Text, z. B. „3,1° · links tiefer“. */
function useFormatMetric() {
  const { t, locale } = useT();
  return (k: PostureMetric, v: number) => {
    const n = Math.abs(v).toLocaleString(locale, { maximumFractionDigits: 1 });
    const unit = DEG.includes(k) ? t("everyday.posture.units.deg", { n }) : t("everyday.posture.units.pct", { n });
    if (Math.abs(v) < 0.5) return unit;
    if (DEG.includes(k)) return `${unit} · ${t(v > 0 ? "everyday.posture.sides.left" : "everyday.posture.sides.right")}`;
    if (k === "headShift") return `${unit} · ${t(v > 0 ? "everyday.posture.sides.leftShift" : "everyday.posture.sides.rightShift")}`;
    return unit;
  };
}

export function PostureCheck() {
  const { t } = useT();
  const router = useRouter();
  const fmt = useFormatMetric();
  const [view, setView] = useState<PostureView>("front");
  const [phase, setPhase] = useState<Phase>("idle");
  const [count, setCount] = useState(COUNTDOWN);
  const [error, setError] = useState<MessageKey | null>(null);
  const [visibleNow, setVisibleNow] = useState(true);
  const [result, setResult] = useState<PostureResult | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const raf = useRef<number | null>(null);
  const samples = useRef<NonNullable<ReturnType<typeof measurePose>>[]>([]);
  const phaseRef = useRef<Phase>("idle");
  const viewRef = useRef<PostureView>("front");
  useEffect(() => { phaseRef.current = phase; }, [phase]);
  useEffect(() => { viewRef.current = view; }, [view]);

  const stop = useCallback(() => {
    if (raf.current !== null) cancelAnimationFrame(raf.current);
    raf.current = null;
    stream.current?.getTracks().forEach((tr) => tr.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
  }, []);
  useEffect(() => stop, [stop]);

  const draw = (pose: readonly Landmark[] | null) => {
    const c = canvas.current, v = video.current;
    if (!c || !v) return;
    if (c.width !== v.videoWidth || c.height !== v.videoHeight) { c.width = v.videoWidth; c.height = v.videoHeight; }
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    if (!pose) return;
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = Math.max(3, c.width / 180);
    ctx.lineCap = "round";
    for (const [a, b] of SKELETON) {
      const p = pose[a], q = pose[b];
      if ((p.visibility ?? 1) < 0.3 || (q.visibility ?? 1) < 0.3) continue;
      ctx.beginPath(); ctx.moveTo(p.x * c.width, p.y * c.height); ctx.lineTo(q.x * c.width, q.y * c.height); ctx.stroke();
    }
    // Hilfslinien: Schulter- und Hüftlinie (vorne) bzw. Lot durch die Hüfte (seitlich)
    ctx.setLineDash([10, 8]);
    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    if (viewRef.current === "front") {
      for (const y of [(pose[11].y + pose[12].y) / 2, (pose[23].y + pose[24].y) / 2]) {
        ctx.beginPath(); ctx.moveTo(0, y * c.height); ctx.lineTo(c.width, y * c.height); ctx.stroke();
      }
    } else {
      const hip = (pose[23].visibility ?? 0) >= (pose[24].visibility ?? 0) ? pose[23] : pose[24];
      ctx.beginPath(); ctx.moveTo(hip.x * c.width, 0); ctx.lineTo(hip.x * c.width, c.height); ctx.stroke();
    }
    ctx.setLineDash([]);
  };

  const begin = async () => {
    setError(null); setResult(null); setSaved(false);
    if (!formCheckSupported()) { setError("everyday.posture.unsupported"); return; }
    setPhase("loading");
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      stream.current = s;
      const v = video.current;
      if (!v) return;
      v.srcObject = s;
      await v.play().catch(() => {});
      const landmarker = await loadPoseLandmarker();
      let last = -1;
      const tick = () => {
        if (!stream.current || !v) return;
        if (v.readyState >= 2 && v.currentTime !== last && v.videoWidth > 0) {
          last = v.currentTime;
          let pose: Landmark[] | null = null;
          try { pose = (landmarker.detectForVideo(v, performance.now()).landmarks[0] as Landmark[] | undefined) ?? null; } catch { pose = null; }
          draw(pose);
          const m = pose ? measurePose(pose, viewRef.current, v.videoWidth / v.videoHeight) : null;
          setVisibleNow(!!m);
          if (m && phaseRef.current === "measuring") samples.current.push(m);
        }
        raf.current = requestAnimationFrame(tick);
      };
      raf.current = requestAnimationFrame(tick);
      setPhase("live");
    } catch (e) {
      stop();
      setPhase("idle");
      setError((e as { name?: string })?.name === "NotAllowedError" ? "everyday.posture.cameraDenied" : "everyday.posture.unsupported");
    }
  };

  const measure = () => {
    samples.current = [];
    setCount(COUNTDOWN);
    setPhase("countdown");
    let n = COUNTDOWN;
    const id = setInterval(() => {
      n -= 1;
      setCount(n);
      if (n > 0) return;
      clearInterval(id);
      setPhase("measuring");
      setTimeout(() => {
        const r = summarizePosture(samples.current, viewRef.current);
        if (!r) { setError("everyday.posture.failed"); setPhase("live"); return; }
        setResult(r);
        setPhase("result");
        stop();
      }, MEASURE_MS);
    }, 1000);
  };

  const save = () => start(async () => {
    if (!result) return;
    const m = result.metrics;
    const res = await savePostureAction({
      view: result.view, score: result.score,
      shoulder_tilt: m.shoulderTilt ?? null, hip_tilt: m.hipTilt ?? null, head_shift: m.headShift ?? null,
      head_forward: m.headForward ?? null, shoulder_forward: m.shoulderForward ?? null,
    });
    if (!res.ok) { setError(res.error as MessageKey); return; }
    setSaved(true);
    router.refresh();
  });

  const camOn = phase === "live" || phase === "countdown" || phase === "measuring" || phase === "loading";
  return (
    <Card data-testid="posture-check">
      <CardHeader title={t("everyday.posture.title")} description={t("everyday.posture.lead")} />
      <CardBody className="space-y-4">
        <div className="grid grid-cols-2 gap-2" role="radiogroup">
          {(["front", "side"] as const).map((v) => (
            <button key={v} type="button" role="radio" aria-checked={view === v} disabled={phase === "countdown" || phase === "measuring"}
              onClick={() => setView(v)} data-testid={`posture-view-${v}`}
              className={`min-h-11 rounded-lg border px-3 text-sm ${view === v ? "border-gold bg-gold/10 font-semibold" : "border-line"}`}>
              {t(`everyday.posture.views.${v}`)}
            </button>
          ))}
        </div>
        <p className="text-sm text-fg-2">{t(`everyday.posture.viewHint.${view}`)}</p>
        {error && <Alert tone="warning">{t(error)}</Alert>}
        <div className={`relative overflow-hidden rounded-xl border border-line bg-black ${camOn ? "" : "hidden"}`}>
          <video ref={video} playsInline muted className="block w-full -scale-x-100" />
          <canvas ref={canvas} aria-hidden className="absolute inset-0 h-full w-full -scale-x-100" />
          {phase === "countdown" && <div className="absolute inset-0 grid place-items-center bg-black/30 text-3xl font-semibold text-white">{t("everyday.posture.countdown", { n: count })}</div>}
          {phase === "measuring" && <div className="absolute inset-x-0 bottom-0 bg-black/60 p-2 text-center text-sm text-white">{t("everyday.posture.measuring")}</div>}
          {phase === "live" && !visibleNow && <div className="absolute inset-x-0 bottom-0 bg-black/60 p-2 text-center text-sm text-white">{t("everyday.posture.notVisible")}</div>}
        </div>
        {result && (
          <div className="space-y-3" data-testid="posture-result">
            <p className="text-lg font-semibold text-gold">{t("everyday.posture.score", { n: result.score })}</p>
            <ul className="space-y-2">
              {(Object.entries(result.metrics) as [PostureMetric, number][]).map(([k, v]) => (
                <li key={k} className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm">
                  <span>{t(`everyday.posture.metrics.${k}`)}</span>
                  <span className="text-right tabular-nums">{fmt(k, v)} · <span className={LEVEL_CLASS[result.levels[k] ?? "ok"]}>{t(`everyday.posture.levels.${result.levels[k] ?? "ok"}`)}</span></span>
                </li>
              ))}
            </ul>
            {postureFixes(result).map((k) => <p key={k} className="rounded-lg border border-gold/40 bg-gold/5 px-3 py-2 text-sm">{t(`everyday.posture.fix.${k}`)}</p>)}
            {postureFixes(result).length > 0 && <Link href="/kunde/training/mobility" className="inline-flex min-h-11 items-center text-sm text-gold hover:underline">{t("everyday.posture.mobilityLink")} →</Link>}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {phase === "idle" && <Button onClick={begin} data-testid="posture-start"><Camera className="size-4" aria-hidden />{t("everyday.posture.start")}</Button>}
          {phase === "loading" && <Button loading>{t("everyday.posture.start")}</Button>}
          {phase === "live" && <Button onClick={measure} data-testid="posture-measure">{t("everyday.posture.measure")}</Button>}
          {camOn && phase !== "loading" && <Button variant="secondary" onClick={() => { stop(); setPhase("idle"); }}><CameraOff className="size-4" aria-hidden />{t("everyday.posture.stop")}</Button>}
          {phase === "result" && !saved && <Button onClick={save} loading={pending} data-testid="posture-save">{t("everyday.posture.save")}</Button>}
          {phase === "result" && <Button variant="secondary" onClick={begin}>{t("everyday.posture.again")}</Button>}
          {saved && <span className="self-center text-sm text-success">{t("everyday.posture.saved")}</span>}
        </div>
        <p className="text-xs text-fg-3">{t("everyday.posture.disclaimer")}</p>
      </CardBody>
    </Card>
  );
}

export function PostureHistory({ rows }: { rows: PostureRow[] }) {
  const { t, locale } = useT();
  const fmt = useFormatMetric();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Card data-testid="posture-history">
      <CardHeader title={t("everyday.posture.history")} />
      <CardBody>
        {rows.length === 0 ? <p className="text-sm text-fg-2">{t("everyday.posture.empty")}</p> : (
          <ul className="space-y-2">
            {rows.map((r) => {
              const vals: [PostureMetric, number | null][] = r.view === "front"
                ? [["shoulderTilt", r.shoulder_tilt], ["hipTilt", r.hip_tilt], ["headShift", r.head_shift]]
                : [["headForward", r.head_forward], ["shoulderForward", r.shoulder_forward]];
              return (
                <li key={r.id} className="flex items-start gap-3 rounded-lg border border-line px-3 py-2">
                  <span className="grid size-11 shrink-0 place-items-center rounded-full border border-gold/50 text-sm font-semibold tabular-nums text-gold">{r.score}</span>
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-medium">{t(`everyday.posture.views.${r.view as PostureView}`)} · {formatDate(r.created_at, locale)}</p>
                    <p className="text-xs text-fg-3">{vals.filter(([, v]) => v != null).map(([k, v]) => `${t(`everyday.posture.metrics.${k}`)} ${fmt(k, Number(v))}`).join(" · ")}</p>
                  </div>
                  <button type="button" aria-label={t("everyday.posture.remove")} disabled={pending} className="grid size-11 place-items-center text-fg-3 hover:text-danger"
                    onClick={() => start(async () => { await deletePostureAction(r.id); router.refresh(); })}><Trash2 className="size-4" aria-hidden /></button>
                </li>
              );
            })}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}
