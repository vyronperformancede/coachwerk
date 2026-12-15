"use client";

import { useMemo, useState, useTransition } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { FileUp, X } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { formatDate, formatNumber } from "@/i18n/format";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { analyzeTrack, MAX_GPX_BYTES, parseGpx, trimTrack, type RunAnalysis } from "@/lib/running/gpx";
import { formatDuration, formatPace, parseDuration, type RaceKey } from "@/lib/running/pace";
import { RUN_KINDS, sessionsNear, type PlanSession } from "@/lib/running/plans";
import { saveRunAction } from "@/server/running-actions";

const RunMap = dynamic(() => import("./run-map").then((m) => m.RunMap), { ssr: false });

const toInt = (v: string) => (v.trim() === "" ? null : Math.round(Number(v.replace(",", "."))));

export function RunLogForm({ today, sessions, doneKeys, race, defaultSession, startWithGpx }: {
  today: string; sessions: PlanSession[]; doneKeys: string[]; race: RaceKey | null; defaultSession: string | null; startWithGpx: boolean;
}) {
  const { t, locale } = useT();
  const router = useRouter();
  const preset = sessions.find((s) => s.key === defaultSession) ?? null;
  const [analysis, setAnalysis] = useState<RunAnalysis | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [gpxError, setGpxError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [type, setType] = useState<"running" | "treadmill">("running");
  const [kind, setKind] = useState<string>(preset ? preset.kind : "");
  const [date, setDate] = useState(preset && preset.date <= today ? preset.date : today);
  const [distance, setDistance] = useState(preset ? String(preset.distanceKm) : "");
  const [duration, setDuration] = useState("");
  const [avgHr, setAvgHr] = useState("");
  const [maxHr, setMaxHr] = useState("");
  const [elevation, setElevation] = useState("");
  const [rpe, setRpe] = useState("");
  const [notes, setNotes] = useState("");
  const [session, setSession] = useState(preset?.key ?? "");
  const [trim, setTrim] = useState<0 | 200 | 500>(200);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const done = useMemo(() => new Set(doneKeys), [doneKeys]);
  const sessionOptions = useMemo(() => {
    const near = sessionsNear(sessions, done, date, 4);
    if (preset && !near.some((s) => s.key === preset.key)) near.unshift(preset);
    return near.slice(0, 6);
  }, [sessions, done, date, preset]);
  const trimmed = useMemo(() => (analysis ? trimTrack(analysis.track, trim) : []), [analysis, trim]);

  const durationS = parseDuration(duration);
  const distanceKm = Number(distance.replace(",", "."));
  const pace = durationS && distanceKm > 0 ? durationS / distanceKm : null;

  async function onFile(file: File | undefined) {
    setGpxError(null);
    if (!file) return;
    if (file.size > MAX_GPX_BYTES) { setGpxError("running.errors.gpxTooLarge"); return; }
    setReading(true);
    try {
      const a = analyzeTrack(parseGpx(await file.text()));
      setAnalysis(a);
      setFileName(file.name);
      setType("running");
      setDistance(formatNumber(a.distanceM / 1000, "en", 2).replace(/,/g, ""));
      if (a.movingS) setDuration(formatDuration(a.movingS));
      if (a.startDate && a.startDate <= today) setDate(a.startDate);
      setAvgHr(a.avgHr ? String(a.avgHr) : "");
      setMaxHr(a.maxHr ? String(a.maxHr) : "");
      setElevation(a.elevationGainM !== null ? String(a.elevationGainM) : "");
    } catch (e) {
      setAnalysis(null);
      setGpxError(e instanceof Error && e.message === "gpx_empty" ? "running.errors.gpxEmpty" : "running.errors.gpxInvalid");
    } finally {
      setReading(false);
    }
  }

  function clearGpx() {
    setAnalysis(null); setFileName(null); setGpxError(null);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!durationS) { setError("running.errors.duration"); return; }
    start(async () => {
      const res = await saveRunAction({
        type, date, durationS, distanceKm, avgHr: toInt(avgHr), maxHr: toInt(maxHr), elevationGainM: toInt(elevation), rpe: toInt(rpe),
        kind: (kind || null) as never, notes, planSession: session || null,
        gpx: analysis && type === "running" ? {
          track: trimmed, profile: analysis.profile, splits: analysis.splits, bestEfforts: analysis.bestEfforts, trimM: trim,
        } : null,
      });
      if (!res.ok) { setError(res.error); return; }
      router.push(`/kunde/laufen/${res.id}`);
      router.refresh();
    });
  }

  const sessionLabel = (s: PlanSession) =>
    `${t(`running.weekdays.${new Date(`${s.date}T00:00:00Z`).getUTCDay() || 7}` as MessageKey)}, ${formatDate(s.date, locale)} · ${t(`running.kinds.${s.kind}` as MessageKey)} (${formatNumber(s.distanceKm, locale, 1)} km)`;

  return (
    <form onSubmit={submit} className="space-y-5" data-testid="run-log-form">
      <FormError error={error ?? undefined} />
      <section className="space-y-2 rounded-xl border border-line p-4">
        <h2 className="text-sm font-semibold">{t("running.form.gpxTitle")}</h2>
        <p className="text-xs text-fg-3">{t("running.form.gpxHint")}</p>
        {analysis ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="min-w-0 truncate text-fg-2">{fileName}</span>
              <Button variant="ghost" size="sm" onClick={clearGpx}><X className="mr-1 size-4" aria-hidden />{t("running.form.gpxRemove")}</Button>
            </div>
            <p role="status" className="text-xs text-success">{t("running.form.gpxRead")}</p>
            {!analysis.movingS && <p className="text-xs text-warning">{t("running.form.gpxNoTime")}</p>}
            {trimmed.length >= 2 && <RunMap track={trimmed} label={t("running.detail.mapLabel")} className="h-56 sm:h-72" />}
            <Field label={t("running.form.privacy")} hint={t("running.form.privacyHint")}>
              {(p) => (
                <Select {...p} value={trim} onChange={(e) => setTrim(Number(e.target.value) as 0 | 200 | 500)}>
                  <option value={200}>{t("running.form.privacy200")}</option>
                  <option value={500}>{t("running.form.privacy500")}</option>
                  <option value={0}>{t("running.form.privacyOff")}</option>
                </Select>
              )}
            </Field>
          </div>
        ) : (
          <label className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-line px-4 py-3 text-sm hover:border-gold/60">
            <FileUp className="size-4" aria-hidden />
            {reading ? t("running.form.gpxReading") : t("running.form.gpxChoose")}
            <input type="file" accept=".gpx,application/gpx+xml,application/xml,text/xml" className="sr-only" data-testid="gpx-input"
              autoFocus={startWithGpx} onChange={(e) => onFile(e.target.files?.[0])} />
          </label>
        )}
        {gpxError && <p role="alert" className="text-sm text-danger">{t(gpxError as MessageKey)}</p>}
      </section>

      <div className="grid gap-3 sm:grid-cols-2">
        {!analysis && (
          <Field label={t("running.form.type")}>
            {(p) => (
              <Select {...p} value={type} onChange={(e) => setType(e.target.value as "running" | "treadmill")}>
                <option value="running">{t("running.types.running")}</option>
                <option value="treadmill">{t("running.types.treadmill")}</option>
              </Select>
            )}
          </Field>
        )}
        <Field label={t("running.form.kind")}>
          {(p) => (
            <Select {...p} value={kind} onChange={(e) => setKind(e.target.value)} name="kind">
              <option value="">{t("running.form.kindNone")}</option>
              {RUN_KINDS.map((k) => <option key={k} value={k}>{t(`running.kinds.${k}` as MessageKey)}</option>)}
            </Select>
          )}
        </Field>
        <Field label={t("running.form.date")}>{(p) => <Input {...p} type="date" value={date} max={today} required onChange={(e) => setDate(e.target.value)} name="date" />}</Field>
        <Field label={t("running.form.distance")}>{(p) => <Input {...p} name="distance" type="number" min={0.1} max={1000} step="0.01" inputMode="decimal" required value={distance} onChange={(e) => setDistance(e.target.value)} />}</Field>
        <Field label={t("running.form.duration")} hint={pace ? t("running.form.pacePreview", { pace: formatPace(pace) }) : t("running.form.durationHint")}>
          {(p) => <Input {...p} name="duration" inputMode="numeric" placeholder="25:30" required value={duration} onChange={(e) => setDuration(e.target.value)} />}
        </Field>
        <Field label={t("running.form.avgHr")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="avgHr" type="number" min={30} max={250} inputMode="numeric" value={avgHr} onChange={(e) => setAvgHr(e.target.value)} />}</Field>
        <Field label={t("running.form.maxHr")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="maxHr" type="number" min={30} max={250} inputMode="numeric" value={maxHr} onChange={(e) => setMaxHr(e.target.value)} />}</Field>
        <Field label={t("running.form.elevation")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="elevation" type="number" min={0} max={20000} inputMode="numeric" value={elevation} onChange={(e) => setElevation(e.target.value)} />}</Field>
        <Field label={t("running.form.rpe")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="rpe" type="number" min={1} max={10} inputMode="numeric" value={rpe} onChange={(e) => setRpe(e.target.value)} />}</Field>
        {race && sessionOptions.length > 0 && (
          <Field label={t("running.form.planSession")}>
            {(p) => (
              <Select {...p} value={session} onChange={(e) => setSession(e.target.value)} name="planSession">
                <option value="">{t("running.form.planSessionNone")}</option>
                {sessionOptions.map((s) => <option key={s.key} value={s.key}>{sessionLabel(s)}</option>)}
              </Select>
            )}
          </Field>
        )}
      </div>
      <Field label={t("running.form.notes")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="notes" rows={2} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} />}</Field>
      <div className="flex justify-end">
        <Button type="submit" loading={pending}>{t("running.form.save")}</Button>
      </div>
    </form>
  );
}
