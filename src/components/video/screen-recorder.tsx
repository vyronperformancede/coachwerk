"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Circle, Monitor, Pause, Play, Square } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { directUpload } from "@/lib/files/direct-upload";
import { formatTime, RECORDER_MIME_CANDIDATES, RECORDING_MAX_BYTES, RECORDING_MAX_SECONDS, RECORDING_VIDEO_BPS } from "@/lib/video";
import { createRecordingAction } from "@/app/app/videos/actions";

const noop = () => () => {};
type Phase = "setup" | "consent" | "recording" | "paused" | "review" | "uploading";
interface ContextOption { type: "checkin" | "program" | "nutrition_plan"; id: string; label: string }

/**
 * Bildschirmaufnahme im Browser: Bildschirm/Fenster, optional Mikrofon und Webcam-Einblendung.
 * Jede Freigabe fragt der Browser einzeln ab; vorher erklärt ein eigener Schritt, was angefragt wird.
 * Die Aufnahme bleibt lokal, bis sie geprüft und ausdrücklich hochgeladen wird.
 */
export function ScreenRecorder({ clients, contexts, defaults }: {
  clients: { id: string; name: string }[];
  contexts: Record<string, ContextOption[]>;
  defaults: { clientId?: string; context?: string };
}) {
  const { t } = useT();
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("setup");
  const [clientId, setClientId] = useState(defaults.clientId ?? "");
  const [context, setContext] = useState(defaults.context ?? "");
  const [title, setTitle] = useState(t("recorder.defaultTitle"));
  const [message, setMessage] = useState("");
  const [useMic, setUseMic] = useState(true);
  const [useCam, setUseCam] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [bytes, setBytes] = useState(0);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const streams = useRef<MediaStream[]>([]);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const raf = useRef(0);
  const camPreview = useRef<HTMLVideoElement>(null);
  // Erst im Browser bekannt; auf dem Server null (kein Hydration-Unterschied)
  const supported = useSyncExternalStore(noop, () => !!navigator.mediaDevices?.getDisplayMedia && typeof MediaRecorder !== "undefined", () => null);

  const cleanup = () => {
    cancelAnimationFrame(raf.current);
    streams.current.forEach((s) => s.getTracks().forEach((tr) => tr.stop()));
    streams.current = [];
  };
  useEffect(() => () => cleanup(), []);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => {
    if (phase !== "recording") return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [phase]);

  const start = async () => {
    setError(null);
    let display: MediaStream;
    try {
      display = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: false });
    } catch { setError("recorder.errors.screenDenied"); setPhase("setup"); return; }
    streams.current = [display];
    let mic: MediaStream | null = null, cam: MediaStream | null = null;
    if (useMic) {
      try { mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); streams.current.push(mic); }
      catch { setError("recorder.errors.micDenied"); }
    }
    if (useCam) {
      try { cam = await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 240 } }); streams.current.push(cam); }
      catch { setError("recorder.errors.camDenied"); }
    }
    let videoTrack = display.getVideoTracks()[0];
    if (cam) {
      // Webcam unten rechts einblenden: Bildschirm und Kamera auf ein Canvas zeichnen
      const screen = document.createElement("video"), face = document.createElement("video");
      screen.srcObject = display; face.srcObject = cam; screen.muted = face.muted = true;
      await Promise.all([screen.play(), face.play()]).catch(() => null);
      const s = videoTrack.getSettings();
      const canvas = document.createElement("canvas");
      canvas.width = Math.min(s.width ?? 1280, 1920); canvas.height = Math.round(canvas.width * ((s.height ?? 720) / (s.width ?? 1280)));
      const ctx = canvas.getContext("2d")!;
      const draw = () => {
        ctx.drawImage(screen, 0, 0, canvas.width, canvas.height);
        const w = Math.round(canvas.width * 0.2), h = Math.round(w * 0.75), x = canvas.width - w - 16, y = canvas.height - h - 16;
        ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.clip(); ctx.drawImage(face, x, y, w, h); ctx.restore();
        ctx.strokeStyle = "#CFAE5A"; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.stroke();
        raf.current = requestAnimationFrame(draw);
      };
      draw();
      const canvasStream = canvas.captureStream(30);
      streams.current.push(canvasStream);
      videoTrack = canvasStream.getVideoTracks()[0];
      if (camPreview.current) camPreview.current.srcObject = cam;
    }
    const tracks = [videoTrack, ...(mic?.getAudioTracks() ?? [])];
    const mimeType = RECORDER_MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m));
    const rec = new MediaRecorder(new MediaStream(tracks), { ...(mimeType ? { mimeType } : {}), videoBitsPerSecond: RECORDING_VIDEO_BPS, audioBitsPerSecond: 64_000 });
    chunks.current = []; setBytes(0); setSeconds(0);
    rec.ondataavailable = (e) => { if (e.data.size) { chunks.current.push(e.data); setBytes((b) => b + e.data.size); } };
    rec.onstop = () => {
      cleanup();
      const b = new Blob(chunks.current, { type: (rec.mimeType || "video/webm").split(";")[0] });
      setBlob(b); setPreview(URL.createObjectURL(b)); setPhase("review");
    };
    // Beendet der Nutzer die Freigabe über die Browserleiste, endet die Aufnahme
    display.getVideoTracks()[0].addEventListener("ended", () => { if (rec.state !== "inactive") rec.stop(); });
    rec.start(1000);
    recorder.current = rec;
    setPhase("recording");
  };
  const stop = () => { if (recorder.current && recorder.current.state !== "inactive") recorder.current.stop(); };
  // Automatisch beenden, wenn Dauer- oder Größengrenze erreicht ist
  useEffect(() => {
    if (phase === "recording" && (seconds >= RECORDING_MAX_SECONDS || bytes >= RECORDING_MAX_BYTES) && recorder.current?.state === "recording") recorder.current.stop();
  }, [seconds, bytes, phase]);
  const pause = () => { recorder.current?.pause(); setPhase("paused"); };
  const resume = () => { recorder.current?.resume(); setPhase("recording"); };
  const discard = () => { setBlob(null); setPreview(null); setSeconds(0); setBytes(0); setPhase("setup"); };

  const upload = async () => {
    if (!blob || !clientId) { setError("recorder.errors.client"); return; }
    if (blob.size > RECORDING_MAX_BYTES + 2 * 1024 * 1024) { setError("files.errorTooLarge"); return; }
    setError(null); setPhase("uploading"); setProgress(0);
    const up = await directUpload(blob, { scope: "screen_recording", clientId, onProgress: setProgress });
    if (!up.ok) { setError(up.error); setPhase("review"); return; }
    const ctx = (contexts[clientId] ?? []).find((c) => `${c.type}:${c.id}` === context);
    const res = await createRecordingAction({
      clientId, fileId: up.id, title: title.trim() || t("recorder.defaultTitle"), message: message.trim() || undefined,
      durationS: Math.max(1, seconds), contextType: ctx?.type ?? null, contextId: ctx?.id ?? null,
    });
    if (!res.ok || !res.data?.id) { setError(res.error ?? "errors.generic"); setPhase("review"); return; }
    router.push(`/app/videos/aufnahme/${res.data.id}`);
  };

  if (supported === null) return null;
  if (!supported) return <Alert tone="warning">{t("recorder.unsupported")}</Alert>;
  const ctxOptions = contexts[clientId] ?? [];

  return (
    <div className="space-y-4" data-testid="screen-recorder">
      {error && <Alert tone="danger">{t(error as MessageKey)}</Alert>}
      {phase === "setup" && (
        <div className="space-y-3">
          <Field label={t("recorder.client")}>{(p) => (
            <Select {...p} value={clientId} onChange={(e) => { setClientId(e.target.value); setContext(""); }} required>
              <option value="" disabled>{t("recorder.chooseClient")}</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          )}</Field>
          <Field label={t("recorder.context")} optionalLabel={t("common.optional")}>{(p) => (
            <Select {...p} value={context} onChange={(e) => setContext(e.target.value)} disabled={!clientId}>
              <option value="">{t("recorder.noContext")}</option>
              {ctxOptions.map((c) => <option key={`${c.type}:${c.id}`} value={`${c.type}:${c.id}`}>{t(`recorder.contextTypes.${c.type}` as MessageKey)}: {c.label}</option>)}
            </Select>
          )}</Field>
          <Field label={t("recorder.title")}>{(p) => <Input {...p} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} />}</Field>
          <Field label={t("recorder.message")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={4000} rows={3} />}</Field>
          <Checkbox label={t("recorder.mic")} checked={useMic} onChange={(e) => setUseMic(e.target.checked)} />
          <Checkbox label={t("recorder.cam")} checked={useCam} onChange={(e) => setUseCam(e.target.checked)} />
          <p className="text-xs text-fg-3">{t("recorder.limits", { minutes: RECORDING_MAX_SECONDS / 60, mb: Math.round(RECORDING_MAX_BYTES / 1024 / 1024) })}</p>
          <Button onClick={() => (clientId ? setPhase("consent") : setError("recorder.errors.client"))}><Monitor className="size-4" aria-hidden />{t("recorder.prepare")}</Button>
        </div>
      )}
      {phase === "consent" && (
        <div className="space-y-3" role="dialog" aria-labelledby="rec-consent-title">
          <p id="rec-consent-title" className="font-semibold">{t("recorder.consentTitle")}</p>
          <ul className="list-disc space-y-1 pl-5 text-sm text-fg-2">
            <li>{t("recorder.consentScreen")}</li>
            {useMic && <li>{t("recorder.consentMic")}</li>}
            {useCam && <li>{t("recorder.consentCam")}</li>}
            <li>{t("recorder.consentLocal")}</li>
          </ul>
          <Alert tone="warning">{t("recorder.consentPrivacy")}</Alert>
          <div className="flex gap-2">
            <Button onClick={start}><Circle className="size-4 fill-current" aria-hidden />{t("recorder.startNow")}</Button>
            <Button variant="ghost" onClick={() => setPhase("setup")}>{t("common.cancel")}</Button>
          </div>
        </div>
      )}
      {(phase === "recording" || phase === "paused") && (
        <div className="space-y-3">
          <p role="status" className="flex items-center gap-2 text-sm">
            <span className={phase === "recording" ? "size-3 animate-pulse rounded-full bg-danger" : "size-3 rounded-full bg-fg-3"} aria-hidden />
            {phase === "recording" ? t("recorder.recording") : t("recorder.paused")} · <span className="tabular-nums">{formatTime(seconds).split(".")[0]} / {formatTime(RECORDING_MAX_SECONDS).split(".")[0]}</span>
            · <span className="tabular-nums">{(bytes / 1024 / 1024).toFixed(1)} MB</span>
          </p>
          {useCam && <video ref={camPreview} autoPlay muted playsInline className="h-24 rounded-lg border border-gold" aria-label={t("recorder.camPreview")} />}
          <div className="flex gap-2">
            {phase === "recording"
              ? <Button variant="secondary" onClick={pause}><Pause className="size-4" aria-hidden />{t("recorder.pause")}</Button>
              : <Button variant="secondary" onClick={resume}><Play className="size-4" aria-hidden />{t("recorder.resume")}</Button>}
            <Button variant="danger" onClick={stop}><Square className="size-4" aria-hidden />{t("recorder.stop")}</Button>
          </div>
        </div>
      )}
      {(phase === "review" || phase === "uploading") && preview && (
        <div className="space-y-3">
          <p className="font-semibold">{t("recorder.review")}</p>
          <p className="text-sm text-fg-2">{t("recorder.reviewHint")}</p>
          <video src={preview} controls playsInline className="w-full rounded-lg border border-line bg-black" data-testid="recording-preview" />
          <p className="text-xs text-fg-3">{formatTime(seconds).split(".")[0]} · {((blob?.size ?? 0) / 1024 / 1024).toFixed(1)} MB</p>
          {phase === "uploading" ? (
            <div className="space-y-1" role="status">
              <div className="h-2 rounded-full bg-surface-2" role="progressbar" aria-label={t("recorder.uploading")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
                <div className="h-2 rounded-full bg-gold transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} />
              </div>
              <p className="text-xs text-fg-2">{t("recorder.uploading")} {Math.round(progress * 100)} %</p>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button onClick={upload}>{t("recorder.upload")}</Button>
              <Button variant="secondary" onClick={() => { discard(); setPhase("consent"); }}>{t("recorder.again")}</Button>
              <Button variant="ghost" onClick={discard}>{t("recorder.discard")}</Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
