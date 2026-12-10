"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { ChevronLeft, ChevronRight, Mic, Minus, MoveUpRight, Pause, Play, Square, Trash2, Type, ZoomIn, ZoomOut, Circle as CircleIcon, Pencil, Triangle, Hand, MessageSquare } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { cn } from "@/components/ui/cn";
import { angleDeg, clamp01, COLORS, formatTime, POINTS_NEEDED, simplify, SPEEDS, visibleAt, type Annotation, type Point } from "@/lib/video";
import { directUpload } from "@/lib/files/direct-upload";
import { addAnnotationAction, deleteAnnotationAction } from "@/app/app/videos/actions";

type Tool = "pan" | "line" | "arrow" | "angle" | "circle" | "freehand" | "text";
type Track = "main" | "compare";
const FRAME = 1 / 30;

/** Zeichnet Markierungen einer Spur über dem Video (Koordinaten 0…1, unabhängig von der Anzeigegröße). */
function Overlay({ items, aspect, draft }: { items: Annotation[]; aspect: number; draft?: { kind: Tool; points: Point[]; color: string } | null }) {
  const shapes = [...items, ...(draft && draft.points.length ? [{ id: "draft", kind: draft.kind, points: draft.points, color: draft.color, body: null } as unknown as Annotation] : [])];
  return (
    <>
      <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden>
        <defs>
          {COLORS.map((c) => (
            <marker key={c} id={`arrow-${c.slice(1)}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill={c} />
            </marker>
          ))}
        </defs>
        {shapes.map((a) => {
          const p = a.points;
          const common = { stroke: a.color, strokeWidth: 3, fill: "none", vectorEffect: "non-scaling-stroke" as const, strokeLinecap: "round" as const };
          if ((a.kind === "line" || a.kind === "arrow") && p.length >= 2)
            return <line key={a.id} x1={p[0][0]} y1={p[0][1]} x2={p[1][0]} y2={p[1][1]} {...common} markerEnd={a.kind === "arrow" ? `url(#arrow-${a.color.slice(1)})` : undefined} />;
          if (a.kind === "angle" && p.length >= 2) return <polyline key={a.id} points={p.map((q) => q.join(",")).join(" ")} {...common} />;
          if (a.kind === "circle" && p.length === 2) {
            const r = Math.hypot((p[1][0] - p[0][0]) * aspect, p[1][1] - p[0][1]);
            return <ellipse key={a.id} cx={p[0][0]} cy={p[0][1]} rx={r / aspect} ry={r} {...common} />;
          }
          if (a.kind === "freehand" && p.length >= 2) return <polyline key={a.id} points={p.map((q) => q.join(",")).join(" ")} {...common} strokeLinejoin="round" />;
          return null;
        })}
      </svg>
      {shapes.map((a) => {
        if (a.kind === "angle" && a.points.length === 3) {
          const [, b] = a.points;
          return <span key={`${a.id}-deg`} className="pointer-events-none absolute -translate-y-full rounded bg-black/75 px-1.5 text-xs font-semibold tabular-nums" style={{ left: `${b[0] * 100}%`, top: `${b[1] * 100}%`, color: a.color }}>{angleDeg(a.points[0], b, a.points[2], aspect)}°</span>;
        }
        if (a.kind === "text" && a.points.length === 1 && a.body)
          return <span key={`${a.id}-txt`} className="pointer-events-none absolute max-w-[60%] rounded bg-black/75 px-1.5 py-0.5 text-xs font-medium" style={{ left: `${a.points[0][0] * 100}%`, top: `${a.points[0][1] * 100}%`, color: a.color }}>{a.body}</span>;
        return null;
      })}
    </>
  );
}

export function VideoAnalyzer({ analysisId, mainUrl, compareUrl, initial, canEdit, clientId }: {
  analysisId: string; mainUrl: string; compareUrl: string | null; initial: Annotation[]; canEdit: boolean; clientId: string;
}) {
  const { t } = useT();
  const main = useRef<HTMLVideoElement>(null);
  const compare = useRef<HTMLVideoElement>(null);
  const [items, setItems] = useState<Annotation[]>(initial);
  const [time, setTime] = useState({ main: 0, compare: 0 });
  const [duration, setDuration] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [aspect, setAspect] = useState({ main: 16 / 9, compare: 16 / 9 });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<Point>([0, 0]);
  const [tool, setTool] = useState<Tool>("pan");
  const [color, setColor] = useState<string>(COLORS[0]);
  const [draft, setDraft] = useState<{ track: Track; kind: Tool; points: Point[] } | null>(null);
  const [textAt, setTextAt] = useState<{ track: Track; point: Point } | null>(null);
  const [duration2, setDuration2] = useState(1);
  const [sync, setSync] = useState(true);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const panStart = useRef<{ x: number; y: number; pan: Point } | null>(null);
  const offset = useRef(0);

  const video = (track: Track) => (track === "main" ? main.current : compare.current);
  const both = (fn: (v: HTMLVideoElement) => void) => { if (main.current) fn(main.current); if (sync && compare.current) fn(compare.current); };

  useEffect(() => {
    const v = main.current;
    if (!v) return;
    let raf = 0;
    const tick = () => { setTime({ main: main.current?.currentTime ?? 0, compare: compare.current?.currentTime ?? 0 }); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const togglePlay = useCallback(() => {
    const v = main.current;
    if (!v) return;
    if (v.paused) {
      if (sync && compare.current) compare.current.currentTime = Math.max(0, v.currentTime + offset.current);
      both((x) => { void x.play(); });
      setPlaying(true);
    } else { both((x) => x.pause()); setPlaying(false); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sync]);
  const step = useCallback((dir: number) => {
    both((x) => { x.pause(); x.currentTime = Math.max(0, Math.min(x.duration || Infinity, x.currentTime + dir * FRAME)); });
    setPlaying(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sync]);
  const seek = (t: number) => {
    if (main.current) main.current.currentTime = t;
    if (sync && compare.current) compare.current.currentTime = Math.max(0, t + offset.current);
  };
  const setRate = (r: number) => { setSpeed(r); both((x) => { x.playbackRate = r; }); };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, select, [contenteditable]")) return;
      if (e.key === " ") { e.preventDefault(); togglePlay(); }
      if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); }
      if (e.key === "ArrowRight") { e.preventDefault(); step(1); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [togglePlay, step]);

  const toPoint = (e: RPointerEvent<HTMLDivElement>): Point => {
    const r = e.currentTarget.getBoundingClientRect();
    return [clamp01((e.clientX - r.left) / r.width), clamp01((e.clientY - r.top) / r.height)];
  };

  const save = async (track: Track, kind: Annotation["kind"], points: Point[], body: string | null = null, audioFileId: string | null = null) => {
    const v = video(track);
    const t0 = Math.round((v?.currentTime ?? 0) * 1000) / 1000;
    const payload = { track, t_start: t0, t_end: null, kind, points, color, body, audio_file_id: audioFileId };
    setBusy(true);
    const res = await addAnnotationAction({ analysisId, ...payload, color: color as (typeof COLORS)[number] });
    setBusy(false);
    if (!res.ok || !res.data?.id) { setError(res.error ?? "videoAnalysis.errors.save"); return; }
    setError(null);
    setItems((xs) => [...xs, { id: res.data!.id, ...payload } as Annotation].sort((a, b) => a.t_start - b.t_start));
  };

  const onDown = (track: Track) => (e: RPointerEvent<HTMLDivElement>) => {
    if (!canEdit || tool === "pan") {
      if (zoom > 1) { panStart.current = { x: e.clientX, y: e.clientY, pan }; e.currentTarget.setPointerCapture(e.pointerId); }
      return;
    }
    video(track)?.pause(); setPlaying(false);
    const p = toPoint(e);
    if (tool === "text") { setTextAt({ track, point: p }); return; }
    if (tool === "freehand") { e.currentTarget.setPointerCapture(e.pointerId); setDraft({ track, kind: tool, points: [p] }); return; }
    const need = POINTS_NEEDED[tool];
    const pts = draft && draft.track === track && draft.kind === tool ? [...draft.points, p] : [p];
    if (tool !== "angle" && pts.length === 1) { e.currentTarget.setPointerCapture(e.pointerId); setDraft({ track, kind: tool, points: [p, p] }); return; }
    if (pts.length >= need) { setDraft(null); void save(track, tool, pts.slice(0, need)); } else setDraft({ track, kind: tool, points: pts });
  };
  const onMove = (track: Track) => (e: RPointerEvent<HTMLDivElement>) => {
    if (panStart.current) {
      const s = panStart.current, r = e.currentTarget.getBoundingClientRect();
      setPan([s.pan[0] + (e.clientX - s.x) / r.width * zoom, s.pan[1] + (e.clientY - s.y) / r.height * zoom]);
      return;
    }
    if (!draft || draft.track !== track) return;
    const p = toPoint(e);
    if (draft.kind === "freehand") setDraft({ ...draft, points: [...draft.points, p] });
    else if (draft.kind !== "angle" && draft.points.length === 2) setDraft({ ...draft, points: [draft.points[0], p] });
  };
  const onUp = (track: Track) => (e: RPointerEvent<HTMLDivElement>) => {
    if (panStart.current) { panStart.current = null; return; }
    if (!draft || draft.track !== track) return;
    if (draft.kind === "freehand") {
      const pts = simplify(draft.points);
      setDraft(null);
      if (pts.length >= 2) void save(track, "freehand", pts);
    } else if (draft.kind !== "angle" && draft.points.length === 2) {
      const end = toPoint(e);
      const [a] = draft.points;
      setDraft(null);
      if (Math.hypot(end[0] - a[0], end[1] - a[1]) > 0.01) void save(track, draft.kind as Annotation["kind"], [a, end]);
    }
  };

  const remove = async (id: string) => {
    const res = await deleteAnnotationAction(id);
    if (res.ok) setItems((xs) => xs.filter((x) => x.id !== id)); else setError(res.error ?? "errors.generic");
  };

  // Audiokommentar
  const rec = useRef<MediaRecorder | null>(null);
  const [recording, setRecording] = useState(false);
  const startAudio = async () => {
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) { setError("videoAnalysis.errors.noRecorder"); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((m) => MediaRecorder.isTypeSupported(m));
      const r = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      const chunks: Blob[] = [];
      const at = main.current?.currentTime ?? 0;
      r.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      r.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(chunks, { type: (r.mimeType || "audio/webm").replace(/^video\//, "audio/") });
        setBusy(true);
        const up = await directUpload(blob, { scope: "analysis_audio", clientId });
        setBusy(false);
        if (!up.ok) { setError(up.error); return; }
        if (main.current) main.current.currentTime = at;
        await save("main", "audio", [], null, up.id);
      };
      main.current?.pause(); setPlaying(false);
      r.start(); rec.current = r; setRecording(true);
    } catch { setError("videoAnalysis.errors.micDenied"); }
  };
  const stopAudio = () => { rec.current?.stop(); setRecording(false); };

  const visible = (track: Track) => items.filter((a) => a.track === track && visibleAt(a, time[track]));
  const notes = useMemo(() => [...items].sort((a, b) => a.t_start - b.t_start), [items]);
  const tools: { key: Tool; icon: React.ReactNode }[] = [
    { key: "pan", icon: <Hand className="size-4" aria-hidden /> }, { key: "line", icon: <Minus className="size-4" aria-hidden /> },
    { key: "arrow", icon: <MoveUpRight className="size-4" aria-hidden /> }, { key: "angle", icon: <Triangle className="size-4" aria-hidden /> },
    { key: "circle", icon: <CircleIcon className="size-4" aria-hidden /> }, { key: "freehand", icon: <Pencil className="size-4" aria-hidden /> },
    { key: "text", icon: <Type className="size-4" aria-hidden /> },
  ];

  const stage = (track: Track, url: string, ref: React.RefObject<HTMLVideoElement | null>) => (
    <div className="relative overflow-hidden rounded-lg border border-line bg-black" style={{ aspectRatio: String(aspect[track]) }}>
      <div className="absolute inset-0 origin-center" style={{ transform: `translate(${pan[0] * 100 / zoom}%, ${pan[1] * 100 / zoom}%) scale(${zoom})` }}>
        <video ref={ref} src={url} playsInline preload="auto" muted={track === "compare"} className="h-full w-full"
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            if (v.videoWidth && v.videoHeight) setAspect((s) => ({ ...s, [track]: v.videoWidth / v.videoHeight }));
            if (track === "main") setDuration(v.duration); else setDuration2(v.duration);
          }}
          onEnded={() => setPlaying(false)} data-testid={`video-${track}`} />
        <div className={cn("absolute inset-0 touch-none", canEdit && tool !== "pan" ? "cursor-crosshair" : zoom > 1 ? "cursor-grab" : "")}
          onPointerDown={onDown(track)} onPointerMove={onMove(track)} onPointerUp={onUp(track)} data-testid={`stage-${track}`}>
          <Overlay items={visible(track)} aspect={aspect[track]} draft={draft?.track === track ? { kind: draft.kind, points: draft.points, color } : null} />
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {error && <p role="alert" className="rounded-lg border border-danger/40 px-3 py-2 text-sm text-danger">{t(error as MessageKey)}</p>}
      <div className={cn("grid gap-3", compareUrl && "md:grid-cols-2")}>
        {stage("main", mainUrl, main)}
        {compareUrl && stage("compare", compareUrl, compare)}
      </div>

      {/* Steuerung */}
      <div className="space-y-3 rounded-lg border border-line bg-surface p-3">
        <div className="flex items-center gap-3">
          <span className="w-20 text-xs tabular-nums text-fg-2" aria-live="off">{formatTime(time.main)}</span>
          <input type="range" min={0} max={duration || 0} step={0.01} value={time.main} onChange={(e) => seek(Number(e.target.value))}
            aria-label={t("videoAnalysis.position")} className="flex-1 accent-[var(--cw-accent)]" />
          <span className="w-20 text-right text-xs tabular-nums text-fg-3">{formatTime(duration)}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => step(-1)} aria-label={t("videoAnalysis.frameBack")}><ChevronLeft className="size-4" aria-hidden /></Button>
          <Button size="sm" onClick={togglePlay} aria-label={playing ? t("videoAnalysis.pause") : t("videoAnalysis.play")}>
            {playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
          </Button>
          <Button size="sm" variant="secondary" onClick={() => step(1)} aria-label={t("videoAnalysis.frameForward")}><ChevronRight className="size-4" aria-hidden /></Button>
          <label className="flex items-center gap-2 text-sm text-fg-2">
            <span>{t("videoAnalysis.speed")}</span>
            <Select value={String(speed)} onChange={(e) => setRate(Number(e.target.value))} className="h-9 w-24">
              {SPEEDS.map((s) => <option key={s} value={s}>{s}×</option>)}
            </Select>
          </label>
          <Button size="sm" variant="secondary" onClick={() => setZoom((z) => Math.max(1, z - 0.5))} aria-label={t("videoAnalysis.zoomOut")} disabled={zoom <= 1}><ZoomOut className="size-4" aria-hidden /></Button>
          <span className="w-10 text-center text-xs tabular-nums">{zoom}×</span>
          <Button size="sm" variant="secondary" onClick={() => setZoom((z) => Math.min(4, z + 0.5))} aria-label={t("videoAnalysis.zoomIn")} disabled={zoom >= 4}><ZoomIn className="size-4" aria-hidden /></Button>
          {zoom > 1 && <Button size="sm" variant="ghost" onClick={() => { setZoom(1); setPan([0, 0]); }}>{t("videoAnalysis.resetZoom")}</Button>}
          {compareUrl && (
            <label className="ml-auto flex items-center gap-2 text-sm text-fg-2">
              <input type="checkbox" checked={sync} onChange={(e) => { setSync(e.target.checked); if (e.target.checked && main.current && compare.current) offset.current = compare.current.currentTime - main.current.currentTime; }} className="size-4 accent-[var(--cw-accent)]" />
              {t("videoAnalysis.sync")}
            </label>
          )}
        </div>
        {compareUrl && !sync && (
          <div className="flex items-center gap-3">
            <span className="w-20 text-xs tabular-nums text-fg-2">{formatTime(time.compare)}</span>
            <input type="range" min={0} max={duration2} step={0.01} value={time.compare} onChange={(e) => { if (compare.current) compare.current.currentTime = Number(e.target.value); }}
              aria-label={t("videoAnalysis.positionCompare")} className="flex-1 accent-[var(--cw-accent)]" />
          </div>
        )}
        {canEdit && (
          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
            <div role="toolbar" aria-label={t("videoAnalysis.tools")} className="flex flex-wrap gap-1">
              {tools.map((x) => (
                <button key={x.key} type="button" onClick={() => { setTool(x.key); setDraft(null); setTextAt(null); }} aria-pressed={tool === x.key}
                  className={cn("flex min-h-9 items-center gap-1.5 rounded-lg border px-2.5 text-sm", tool === x.key ? "border-gold bg-gold/15 text-fg" : "border-line text-fg-2 hover:text-fg")}>
                  {x.icon}<span>{t(`videoAnalysis.tool.${x.key}` as MessageKey)}</span>
                </button>
              ))}
            </div>
            <div className="flex gap-1" role="radiogroup" aria-label={t("videoAnalysis.color")}>
              {COLORS.map((c) => (
                <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={t(`videoAnalysis.colors.${c.slice(1)}` as MessageKey)} onClick={() => setColor(c)}
                  className={cn("size-8 rounded-full border-2", color === c ? "border-fg" : "border-transparent")} style={{ background: c }} />
              ))}
            </div>
            {tool === "angle" && <span className="text-xs text-fg-3">{t("videoAnalysis.angleHint")}</span>}
          </div>
        )}
        {textAt && (
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const v = String(new FormData(e.currentTarget).get("txt") ?? "").trim(); if (v) void save(textAt.track, "text", [textAt.point], v); setTextAt(null); }}>
            <Input name="txt" autoFocus maxLength={200} placeholder={t("videoAnalysis.textPlaceholder")} aria-label={t("videoAnalysis.textPlaceholder")} />
            <Button type="submit" size="sm">{t("common.save")}</Button>
          </form>
        )}
      </div>

      {/* Kommentare mit Zeitstempel */}
      <div className="rounded-lg border border-line bg-surface">
        <p className="border-b border-line px-4 py-3 text-sm font-semibold">{t("videoAnalysis.timeline")}</p>
        {canEdit && (
          <div className="flex flex-wrap gap-2 border-b border-line p-3">
            <form className="flex min-w-60 flex-1 gap-2" onSubmit={(e) => { e.preventDefault(); if (comment.trim()) { void save("main", "comment", [], comment.trim()); setComment(""); } }}>
              <Input value={comment} onChange={(e) => setComment(e.target.value)} maxLength={2000} placeholder={t("videoAnalysis.commentAt", { time: formatTime(time.main) })} aria-label={t("videoAnalysis.comment")} />
              <Button type="submit" size="sm" disabled={busy || !comment.trim()}><MessageSquare className="size-4" aria-hidden />{t("videoAnalysis.addComment")}</Button>
            </form>
            {recording
              ? <Button size="sm" variant="danger" onClick={stopAudio}><Square className="size-4" aria-hidden />{t("videoAnalysis.stopAudio")}</Button>
              : <Button size="sm" variant="secondary" onClick={startAudio} loading={busy}><Mic className="size-4" aria-hidden />{t("videoAnalysis.audioComment")}</Button>}
          </div>
        )}
        {!notes.length ? <p className="px-4 py-3 text-sm text-fg-3">{t("videoAnalysis.noAnnotations")}</p> : (
          <ul className="max-h-80 divide-y divide-line overflow-y-auto" data-testid="annotation-list">
            {notes.map((a) => (
              <li key={a.id} className="flex items-start gap-3 px-4 py-2 text-sm">
                <button type="button" className="w-16 shrink-0 text-left tabular-nums text-gold hover:underline" onClick={() => { const v = video(a.track); if (v) { v.pause(); v.currentTime = a.t_start; } if (a.track === "main") seek(a.t_start); setPlaying(false); }}>
                  {formatTime(a.t_start)}
                </button>
                <span className="flex-1">
                  <span className="mr-2 inline-block size-2.5 rounded-full align-middle" style={{ background: a.color }} aria-hidden />
                  <span className="text-fg-2">{t(`videoAnalysis.kind.${a.kind}` as MessageKey)}{a.track === "compare" ? ` · ${t("videoAnalysis.compareVideo")}` : ""}</span>
                  {a.kind === "angle" && a.points.length === 3 && <span className="ml-2 tabular-nums">{angleDeg(a.points[0], a.points[1], a.points[2], aspect[a.track])}°</span>}
                  {a.body && <span className="mt-0.5 block whitespace-pre-line">{a.body}</span>}
                  {a.audio_file_id && <audio controls preload="none" src={`/api/files/${a.audio_file_id}`} className="mt-1 h-9 w-full max-w-sm" />}
                </span>
                {canEdit && <button type="button" onClick={() => remove(a.id)} aria-label={t("common.delete")} className="text-fg-3 hover:text-danger"><Trash2 className="size-4" aria-hidden /></button>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
