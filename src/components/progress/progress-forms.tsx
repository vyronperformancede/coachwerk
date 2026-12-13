"use client";

import { useActionState, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, ScanFace } from "lucide-react";
import { ToolDialog } from "@/components/training/tool-dialog";
import { PoseCamera } from "./pose-camera";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { cn } from "@/components/ui/cn";
import { initialState } from "@/lib/action-state";
import { uploadFile } from "@/lib/files/upload-client";
import { addMeasurementAction, addProgressPhotoAction, createMetricDefinitionAction, saveGoalAction } from "@/server/progress-actions";

function useResetOnOk(ok?: boolean) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (ok) ref.current?.reset(); }, [ok]);
  return ref;
}

export function MeasurementForm({ clientId, metric, unit, today, isBodyFat }: { clientId: string; metric: string; unit: string; today: string; isBodyFat: boolean }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(addMeasurementAction, initialState);
  const ref = useResetOnOk(state.ok);
  return (
    <form ref={ref} action={action} className="space-y-3">
      <input type="hidden" name="clientId" value={clientId} />
      <input type="hidden" name="metric" value={metric} />
      <FormError error={state.error} />
      {state.ok && state.message && <p role="status" className="text-sm text-success">{t(state.message as MessageKey)}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("progress.date")}>{(p) => <Input {...p} type="date" name="date" defaultValue={today} max={today} required />}</Field>
        <Field label={`${t("progress.value")}${unit ? ` (${unit})` : ""}`}>{(p) => <Input {...p} type="number" name="value" inputMode="decimal" step="any" min={0} required />}</Field>
      </div>
      {isBodyFat && (
        <Field label={t("progress.sourceNote")} hint={t("progress.sourceNoteHint")} error={state.fieldErrors?.note ? t(state.fieldErrors.note as MessageKey) : undefined}>
          {(p) => <Input {...p} name="note" maxLength={80} required />}
        </Field>
      )}
      <div className="flex justify-end"><Button type="submit" loading={pending}>{t("progress.add")}</Button></div>
    </form>
  );
}

export function GoalForm({ clientId, metrics, defaultMetric, today }: { clientId: string; metrics: { key: string; label: string }[]; defaultMetric: string; today: string }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(saveGoalAction, initialState);
  const ref = useResetOnOk(state.ok);
  if (!open) return <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>{t("progress.goals.add")}</Button>;
  return (
    <form ref={ref} action={action} className="space-y-3 rounded-lg border border-line p-3">
      <input type="hidden" name="clientId" value={clientId} />
      <FormError error={state.error} />
      {state.ok && <p role="status" className="text-sm text-success">{t("progress.goals.saved")}</p>}
      <Field label={t("progress.goals.metric")}>{(p) => (
        <Select {...p} name="metric" defaultValue={defaultMetric}>{metrics.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}</Select>
      )}</Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("progress.goals.start")} optionalLabel={t("common.optional")} hint={t("progress.goals.startHint")}>{(p) => <Input {...p} type="number" step="any" min={0} name="start" />}</Field>
        <Field label={t("progress.goals.target")}>{(p) => <Input {...p} type="number" step="any" min={0} name="target" required />}</Field>
        <Field label={t("progress.goals.startDate")}>{(p) => <Input {...p} type="date" name="start_date" defaultValue={today} required />}</Field>
        <Field label={t("progress.goals.targetDate")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} type="date" name="target_date" />}</Field>
      </div>
      <Field label={t("progress.goals.note")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="note" maxLength={500} />}</Field>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
        <Button type="submit" size="sm" loading={pending}>{t("common.save")}</Button>
      </div>
    </form>
  );
}

export function MetricDefinitionForm({ orgId, clientId }: { orgId: string; clientId: string }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(createMetricDefinitionAction, initialState);
  const ref = useResetOnOk(state.ok);
  return (
    <form ref={ref} action={action} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="orgId" value={orgId} />
      <input type="hidden" name="clientId" value={clientId} />
      <div className="w-48"><Field label={t("progress.custom.label")}>{(p) => <Input {...p} name="label" maxLength={80} required />}</Field></div>
      <div className="w-24"><Field label={t("progress.custom.unit")}>{(p) => <Input {...p} name="unit" maxLength={12} />}</Field></div>
      <Button type="submit" variant="secondary" loading={pending}>{t("progress.custom.add")}</Button>
      <FormError error={state.error} />
    </form>
  );
}

export function PhotoUpload({ today, guides = {} }: { today: string; guides?: Record<string, string> }) {
  const { t } = useT();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [view, setView] = useState("front");
  const [label, setLabel] = useState("");
  const [date, setDate] = useState(today);
  const [msg, setMsg] = useState<{ ok?: boolean; error?: string }>({});
  const [pending, start] = useTransition();
  const [camera, setCamera] = useState(false);
  const [canCamera, setCanCamera] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- Gerätefähigkeit erst im Browser bekannt
  useEffect(() => { setCanCamera(!!navigator.mediaDevices?.getUserMedia); }, []);
  const onFile = (f: File) => start(async () => {
    setMsg({});
    const up = await uploadFile(f, "progress_photo", undefined, f.name);
    if ("error" in up) { setMsg({ error: up.error }); return; }
    const res = await addProgressPhotoAction({ fileId: up.id, view, label, takenOn: date });
    if (!res.ok) { setMsg({ error: res.error }); return; }
    setMsg({ ok: true });
    setCamera(false);
    if (input.current) input.current.value = "";
    router.refresh();
  });
  return (
    <div className="space-y-3 rounded-lg border border-line p-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={t("progress.photos.view")}>{(p) => (
          <Select {...p} value={view} onChange={(e) => setView(e.target.value)}>
            {(["front", "side", "back", "custom"] as const).map((v) => <option key={v} value={v}>{t(`progress.photos.views.${v}`)}</option>)}
          </Select>
        )}</Field>
        {view === "custom" && <Field label={t("progress.photos.customLabel")}>{(p) => <Input {...p} value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} />}</Field>}
        <Field label={t("progress.photos.takenOn")}>{(p) => <Input {...p} type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />}</Field>
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" data-testid="progress-photo-input" tabIndex={-1} aria-label={t("progress.photos.upload")}
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); }} />
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" loading={pending} onClick={() => input.current?.click()}><Camera className="size-4" aria-hidden />{pending ? t("files.uploading") : t("progress.photos.upload")}</Button>
        {canCamera && <Button variant="secondary" data-testid="pose-open" disabled={pending} onClick={() => setCamera(true)}><ScanFace className="size-4" aria-hidden />{t("trainingTools.ghost.open")}</Button>}
        {msg.ok && <p role="status" className="text-sm text-success">{t("progress.photos.uploaded")}</p>}
        {msg.error && <p role="alert" className="text-sm text-danger">{t(msg.error as MessageKey)}</p>}
      </div>
      <p className="text-xs text-fg-3">{t("files.privacyHint")}</p>
      <ToolDialog open={camera} onClose={() => setCamera(false)} title={`${t("trainingTools.ghost.title")} · ${view === "custom" && label ? label : t(`progress.photos.views.${view}` as MessageKey)}`}>
        <PoseCamera guideSrc={guides[view === "custom" ? `custom:${label}` : view] ?? null} onCapture={onFile} busy={pending} />
        {msg.error && <p role="alert" className="mt-2 text-sm text-danger">{t(msg.error as MessageKey)}</p>}
      </ToolDialog>
    </div>
  );
}

interface ComparePhoto { file_id: string; view: string; date: string; label: string }

/** Vergleich zweier Bilder: nebeneinander mit synchronem Zoom oder als Vorher-Nachher-Slider. */
export function PhotoCompare({ photos, formatDate }: { photos: ComparePhoto[]; formatDate: Record<string, string> }) {
  const { t } = useT();
  const views = useMemo(() => [...new Set(photos.map((p) => p.view))], [photos]);
  const [view, setView] = useState(views[0] ?? "front");
  const list = photos.filter((p) => p.view === view).sort((a, b) => a.date.localeCompare(b.date));
  const [beforeId, setBefore] = useState<string>("");
  const [afterId, setAfter] = useState<string>("");
  const before = list.find((p) => p.file_id === beforeId) ?? list[0];
  const after = list.find((p) => p.file_id === afterId) ?? list[list.length - 1];
  const [mode, setMode] = useState<"side" | "slider">("side");
  const [zoom, setZoom] = useState(1);
  const [split, setSplit] = useState(50);
  const [origin, setOrigin] = useState({ x: 50, y: 50 });

  if (!views.length) return null;
  const imgStyle = { transform: `scale(${zoom})`, transformOrigin: `${origin.x}% ${origin.y}%` };
  const onPan = (e: React.PointerEvent<HTMLDivElement>) => {
    if (zoom === 1 || e.buttons !== 1) return;
    const r = e.currentTarget.getBoundingClientRect();
    setOrigin({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
  };

  return (
    <div className="space-y-3" data-testid="photo-compare">
      <div className="flex flex-wrap items-end gap-3">
        <Field label={t("progress.photos.view")}>{(p) => (
          <Select {...p} value={view} onChange={(e) => { setView(e.target.value); setBefore(""); setAfter(""); }} className="w-40">
            {views.map((v) => <option key={v} value={v}>{t(`progress.photos.views.${v}` as MessageKey)}</option>)}
          </Select>
        )}</Field>
        {list.length >= 2 && (
          <>
            <Field label={t("progress.photos.before")}>{(p) => (
              <Select {...p} value={before.file_id} onChange={(e) => setBefore(e.target.value)} className="w-44">
                {list.map((ph) => <option key={ph.file_id} value={ph.file_id}>{formatDate[ph.date]}{ph.label ? ` · ${ph.label}` : ""}</option>)}
              </Select>
            )}</Field>
            <Field label={t("progress.photos.after")}>{(p) => (
              <Select {...p} value={after.file_id} onChange={(e) => setAfter(e.target.value)} className="w-44">
                {list.map((ph) => <option key={ph.file_id} value={ph.file_id}>{formatDate[ph.date]}{ph.label ? ` · ${ph.label}` : ""}</option>)}
              </Select>
            )}</Field>
          </>
        )}
      </div>
      {list.length < 2 ? <p className="text-sm text-fg-3">{t("progress.photos.needTwo")}</p> : (
        <>
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("progress.photos.compare")}>
            {(["side", "slider"] as const).map((m) => (
              <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}
                className={cn("min-h-9 rounded-full border px-3 text-sm", mode === m ? "border-gold text-gold" : "border-line text-fg-2")}>
                {m === "side" ? t("progress.photos.sideBySide") : t("progress.photos.slider")}
              </button>
            ))}
            {mode === "side" && (
              <label className="ml-auto flex items-center gap-2 text-sm text-fg-2">
                {t("progress.photos.zoom")}
                <input type="range" min={1} max={4} step={0.1} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-32 accent-[var(--cw-accent)]" />
              </label>
            )}
          </div>
          {mode === "side" ? (
            <div className="grid grid-cols-2 gap-2">
              {[before, after].map((ph, i) => (
                <figure key={i} className="space-y-1">
                  <div className="aspect-[3/4] cursor-move overflow-hidden rounded-lg border border-line bg-bg-2" onPointerMove={onPan} onPointerDown={onPan}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- private Datei */}
                    <img src={`/api/files/${ph.file_id}`} alt={`${i ? t("progress.photos.after") : t("progress.photos.before")} ${formatDate[ph.date]}`}
                      className="size-full object-contain transition-transform duration-75" style={imgStyle} draggable={false} />
                  </div>
                  <figcaption className="text-center text-xs text-fg-3">{i ? t("progress.photos.after") : t("progress.photos.before")} · {formatDate[ph.date]}</figcaption>
                </figure>
              ))}
            </div>
          ) : (
            <div className="mx-auto max-w-md space-y-2">
              <div className="relative aspect-[3/4] overflow-hidden rounded-lg border border-line bg-bg-2">
                {/* eslint-disable-next-line @next/next/no-img-element -- private Datei */}
                <img src={`/api/files/${after.file_id}`} alt={`${t("progress.photos.after")} ${formatDate[after.date]}`} className="absolute inset-0 size-full object-contain" draggable={false} />
                <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- private Datei */}
                  <img src={`/api/files/${before.file_id}`} alt={`${t("progress.photos.before")} ${formatDate[before.date]}`} className="size-full object-contain" draggable={false} />
                </div>
                <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-gold" style={{ left: `${split}%` }} aria-hidden />
              </div>
              <input type="range" min={0} max={100} value={split} onChange={(e) => setSplit(Number(e.target.value))} aria-label={t("progress.photos.sliderLabel")} className="w-full accent-[var(--cw-accent)]" />
              <div className="flex justify-between text-xs text-fg-3"><span>{t("progress.photos.before")} · {formatDate[before.date]}</span><span>{t("progress.photos.after")} · {formatDate[after.date]}</span></div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
