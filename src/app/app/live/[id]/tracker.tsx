"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Plus, Timer, Trash2, WifiOff } from "lucide-react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { cn } from "@/components/ui/cn";
import { ExercisePicker } from "@/components/training/exercise-picker";
import { activeSeconds, formatDuration, sessionStats, type TrackerExercise, type TrackerSet } from "@/lib/workout/tracker-model";
import { exercisesFromDay, finishLive, newSet, toLiveSync, type LiveState, type PlanDayOption } from "@/lib/workout/live-model";
import { exerciseInfoForStaffAction, searchExercisesAction } from "@/app/app/training/actions";
import { syncLiveSessionAction } from "../actions";

const DEFAULT_REST = 90;
const storageKey = (id: string) => `vyron-live:${id}`;

function loadLocal(id: string): LiveState | null {
  try { const raw = localStorage.getItem(storageKey(id)); return raw ? (JSON.parse(raw) as LiveState) : null; } catch { return null; }
}

export function LiveTracker({ initial, planDays }: { initial: LiveState; planDays: Record<string, PlanDayOption[]> }) {
  const { t } = useT();
  const router = useRouter();
  const [state, setState] = useState<LiveState>(initial);
  const [active, setActive] = useState(initial.athletes[0]?.client_id ?? "");
  const [online, setOnline] = useState(true);
  const [syncError, setSyncError] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [restEnd, setRestEnd] = useState<number | null>(null);
  const [picker, setPicker] = useState(false);
  const [dayChoice, setDayChoice] = useState("");
  const [confirm, setConfirm] = useState<"completed" | "abandoned" | null>(null);
  const syncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(state);

  // Lokalen (offline erfassten) Stand übernehmen, wenn er neuer ist als der Serverstand
  useEffect(() => {
    const local = loadLocal(initial.id);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- einmalige Übernahme aus localStorage nach dem Mounten
    if (local && local.updatedAt > initial.updatedAt && local.status === "in_progress") setState(local);
    setOnline(navigator.onLine);
  }, [initial]);

  const sync = useCallback(async () => {
    const s = latest.current;
    if (!navigator.onLine) return false;
    const res = await syncLiveSessionAction(toLiveSync(s)).catch(() => ({ ok: false as const, error: "errors.generic" }));
    if (res.ok) {
      setSyncError(false);
      if (latest.current.updatedAt === s.updatedAt) {
        const synced = { ...s, syncedAt: s.updatedAt };
        latest.current = synced;
        setState(synced);
        if (s.status === "in_progress") localStorage.setItem(storageKey(s.id), JSON.stringify(synced)); else localStorage.removeItem(storageKey(s.id));
      }
      return true;
    }
    setSyncError(true);
    return false;
  }, []);

  const scheduleSync = useCallback((immediate = false) => {
    if (syncTimer.current) clearTimeout(syncTimer.current);
    syncTimer.current = setTimeout(() => { void sync(); }, immediate ? 0 : 1500);
  }, [sync]);

  const update = useCallback((fn: (s: LiveState) => LiveState) => {
    setState((prev) => {
      const next = { ...fn(prev), updatedAt: Date.now() };
      latest.current = next;
      try { localStorage.setItem(storageKey(next.id), JSON.stringify(next)); } catch { /* Speicher voll: Sync versucht es trotzdem */ }
      return next;
    });
    scheduleSync();
  }, [scheduleSync]);

  useEffect(() => {
    const on = () => { setOnline(true); scheduleSync(true); };
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const retry = setInterval(() => { if (latest.current.syncedAt !== latest.current.updatedAt) void sync(); }, 30_000);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); clearInterval(tick); clearInterval(retry); };
  }, [scheduleSync, sync]);

  const athlete = state.athletes.find((a) => a.client_id === active) ?? state.athletes[0];
  const days = planDays[athlete?.client_id ?? ""] ?? [];
  const pending = state.syncedAt !== state.updatedAt;

  const updateAthlete = (fn: (ex: TrackerExercise[]) => TrackerExercise[], extra?: { notes?: string; deleted?: string[] }) =>
    update((s) => ({
      ...s,
      athletes: s.athletes.map((a) => a.client_id !== athlete.client_id ? a : {
        ...a,
        tracker: {
          ...a.tracker, exercises: fn(a.tracker.exercises), updatedAt: Date.now(),
          notes: extra?.notes ?? a.tracker.notes, deletedSetIds: [...a.tracker.deletedSetIds, ...(extra?.deleted ?? [])],
        },
      }),
    }));
  const setSet = (exKey: string, setId: string, patch: Partial<TrackerSet>) =>
    updateAthlete((exs) => exs.map((e) => e.key !== exKey ? e : { ...e, sets: e.sets.map((s) => s.id === setId ? { ...s, ...patch } : s) }));
  const num = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")));

  const finish = async (status: "completed" | "abandoned") => {
    const done = finishLive(latest.current, status);
    latest.current = done;
    setState(done);
    localStorage.setItem(storageKey(done.id), JSON.stringify(done));
    if (await sync()) router.refresh();
    setConfirm(null);
  };

  const restLeft = restEnd ? Math.max(0, Math.round((restEnd - now) / 1000)) : 0;
  if (!athlete) return <Alert tone="warning">{t("live.errors.athletes")}</Alert>;
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold">{state.title}</h1>
          <p className="text-sm text-fg-2">{formatDuration(activeSeconds({ ...state, paused_seconds: 0, paused_at: null }, now))}
            {" · "}{!online ? <span className="inline-flex items-center gap-1 text-warning"><WifiOff className="size-4" aria-hidden />{t("live.offline")}</span>
              : pending ? t("live.saving") : t("live.saved")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {restEnd && restLeft > 0 ? (
            <div className="flex items-center gap-1 rounded-lg border border-gold px-3 py-1" role="timer" aria-live="polite">
              <Timer className="size-4 text-gold" aria-hidden /><span className="font-mono text-lg">{formatDuration(restLeft)}</span>
              <Button type="button" variant="ghost" size="sm" onClick={() => setRestEnd((e) => (e ?? Date.now()) + 15_000)}>+15 s</Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setRestEnd(null)}>{t("live.stopRest")}</Button>
            </div>
          ) : null}
          <Button type="button" onClick={() => setConfirm("completed")}>{t("live.finish")}</Button>
          <Button type="button" variant="ghost" onClick={() => setConfirm("abandoned")}>{t("live.abandon")}</Button>
        </div>
      </div>
      {syncError && online && <Alert tone="warning">{t("live.syncError")}</Alert>}
      {confirm && (
        <Alert tone="info">
          <p>{t(confirm === "completed" ? "live.confirmFinish" : "live.confirmAbandon")}</p>
          <div className="mt-2 flex gap-2">
            <Button type="button" size="sm" onClick={() => finish(confirm)}>{t("live.confirmYes")}</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setConfirm(null)}>{t("common.cancel")}</Button>
          </div>
        </Alert>
      )}

      <div role="tablist" aria-label={t("live.athletes")} className="flex gap-2 overflow-x-auto pb-1">
        {state.athletes.map((a) => {
          const st = sessionStats(a.tracker);
          return (
            <button key={a.client_id} role="tab" type="button" aria-selected={a.client_id === athlete.client_id} onClick={() => setActive(a.client_id)}
              className={cn("min-h-12 shrink-0 rounded-xl border px-4 text-left text-sm", a.client_id === athlete.client_id ? "border-gold bg-gold/10 text-fg" : "border-line bg-surface text-fg-2")}>
              <span className="block font-semibold">{a.name}</span>
              <span className="block text-xs text-fg-3">{t("live.setsDone", { count: st.sets })}</span>
            </button>
          );
        })}
      </div>

      <div role="tabpanel" aria-label={athlete.name} className="space-y-3">
        {days.length > 0 && (
          <Card className="flex flex-wrap items-end gap-2 p-3">
            <Field label={t("live.planDay")}>{(p) => (
              <Select {...p} value={dayChoice} onChange={(e) => setDayChoice(e.target.value)}>
                <option value="">{t("live.choosePlanDay")}</option>
                {days.map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
              </Select>
            )}</Field>
            <Button type="button" variant="secondary" disabled={!dayChoice} onClick={() => {
              const d = days.find((x) => x.key === dayChoice);
              if (d) updateAthlete((exs) => [...exs, ...exercisesFromDay(d)]);
              setDayChoice("");
            }}>{t("live.loadDay")}</Button>
          </Card>
        )}

        {athlete.tracker.exercises.length === 0 && <p className="text-sm text-fg-3">{t("live.noExercises")}</p>}
        {athlete.tracker.exercises.map((ex) => (
          <Card key={ex.key} className="p-3 sm:p-4" data-testid="live-exercise">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0"><p className="font-semibold">{ex.name}</p>{ex.target && <p className="text-xs text-fg-3">{ex.target}</p>}</div>
              <Button type="button" variant="ghost" size="sm" aria-label={t("live.removeExercise", { name: ex.name })}
                onClick={() => updateAthlete((exs) => exs.filter((e) => e.key !== ex.key), { deleted: ex.sets.map((s) => s.id) })}><Trash2 className="size-4" aria-hidden /></Button>
            </div>
            <div className="mt-2 space-y-2">
              {ex.sets.map((s, i) => (
                <div key={s.id} className={cn("grid grid-cols-[2.5rem_1fr_1fr_1fr_auto] items-center gap-2", s.completed && "opacity-80")}>
                  <span className="text-center text-sm text-fg-3">{s.set_type === "warmup" ? "W" : i + 1 - ex.sets.filter((x, j) => j < i && x.set_type === "warmup").length}</span>
                  <Input aria-label={t("live.weightFor", { name: ex.name, n: i + 1 })} inputMode="decimal" placeholder="kg" className="h-12 text-base"
                    value={s.weight_kg ?? ""} onChange={(e) => setSet(ex.key, s.id, { weight_kg: num(e.target.value) })} />
                  <Input aria-label={t("live.repsFor", { name: ex.name, n: i + 1 })} inputMode="numeric" placeholder={t("live.reps")} className="h-12 text-base"
                    value={s.reps ?? ""} onChange={(e) => setSet(ex.key, s.id, { reps: num(e.target.value) })} />
                  <Input aria-label={t("live.rpeFor", { name: ex.name, n: i + 1 })} inputMode="decimal" placeholder="RPE" className="h-12 text-base"
                    value={s.rpe ?? ""} onChange={(e) => { const v = num(e.target.value); setSet(ex.key, s.id, { rpe: v != null && v >= 1 && v <= 10 ? v : null }); }} />
                  <button type="button" aria-pressed={s.completed} aria-label={t("live.completeSet", { name: ex.name, n: i + 1 })}
                    onClick={() => {
                      const completed = !s.completed;
                      setSet(ex.key, s.id, { completed, completed_at: completed ? new Date().toISOString() : null });
                      if (completed) setRestEnd(Date.now() + (ex.rest_seconds ?? DEFAULT_REST) * 1000);
                    }}
                    className={cn("flex size-12 items-center justify-center rounded-lg border", s.completed ? "border-success bg-success/20 text-success" : "border-line text-fg-3")}>
                    <Check className="size-5" aria-hidden />
                  </button>
                </div>
              ))}
              <Button type="button" variant="ghost" size="sm" onClick={() => updateAthlete((exs) => exs.map((e) => e.key !== ex.key ? e : { ...e, sets: [...e.sets, newSet(e.sets.at(-1))] }))}>
                <Plus className="size-4" aria-hidden />{t("live.addSet")}
              </Button>
            </div>
          </Card>
        ))}
        <Button type="button" variant="secondary" onClick={() => setPicker(true)}><Plus className="size-4" aria-hidden />{t("live.addExercise")}</Button>
        <Field label={t("live.athleteNotes", { name: athlete.name })}>{(p) => (
          <Textarea {...p} rows={2} maxLength={4000} value={athlete.tracker.notes} onChange={(e) => updateAthlete((x) => x, { notes: e.target.value })} />
        )}</Field>
      </div>

      <Field label={t("live.sessionNotes")}>{(p) => (
        <Textarea {...p} rows={2} maxLength={4000} value={state.notes} onChange={(e) => update((s) => ({ ...s, notes: e.target.value }))} />
      )}</Field>

      <ExercisePicker open={picker} onClose={() => setPicker(false)} search={searchExercisesAction} loadInfo={exerciseInfoForStaffAction}
        onPick={(hit) => updateAthlete((exs) => [...exs, {
          key: crypto.randomUUID(), exercise_id: hit.id, name: hit.name, measure: hit.measure, planned_exercise_id: null, group_key: "",
          rest_seconds: null, target: "", notes: "", skipped: false, sets: [newSet()],
        }])} />
    </div>
  );
}
