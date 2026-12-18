"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ChevronDown, ChevronUp, Copy, GripVertical, Plus, Repeat, Trash2 } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/form";
import { cn } from "@/components/ui/cn";
import { SET_TYPES, type SetType } from "@/lib/validation/training";
import { exerciseInfoForStaffAction, saveProgramStructureAction, searchExercisesAction } from "../actions";
import { circuitOf, cloneDay, cloneWeek, newKey, toStructure, type EditorDay, type EditorExercise, type EditorWeek } from "./editor-types";
import { CIRCUIT_MODES, DEFAULT_CIRCUIT, nextCircuitKey, normalizeCircuit, plannedSeconds, type CircuitConfig } from "@/lib/workout/circuit";
import { formatDuration } from "@/lib/workout/tracker-model";
import { ExercisePicker } from "@/components/training/exercise-picker";
import { setSaveStatus, useSaveStatus } from "@/lib/save-status";

const AUTOSAVE_MS = 1200;

export function ProgramBuilder({ versionId, initial }: { versionId: string; initial: EditorWeek[] }) {
  const { t } = useT();
  const [weeks, setWeeks] = useState<EditorWeek[]>(() =>
    initial.length ? initial : [{ key: newKey(), label: "", phase: "", is_deload: false, days: [] }],
  );
  const [activeWeek, setActiveWeek] = useState(0);
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const status = useSaveStatus();
  const [saveError, setSaveError] = useState<string | null>(null);
  const firstRender = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(weeks);
  useEffect(() => { latest.current = weeks; }, [weeks]);

  const save = useCallback(async () => {
    setSaveStatus("saving");
    const res = await saveProgramStructureAction(versionId, toStructure(latest.current));
    if (res.ok) {
      setSaveStatus("saved");
      setSaveError(null);
    } else {
      setSaveStatus("error");
      setSaveError(res.error ?? "errors.generic");
    }
  }, [versionId]);

  // Debounced Autosave bei jeder Änderung
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    setSaveStatus("dirty");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(save, AUTOSAVE_MS);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [weeks, save]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (status !== "saved") e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [status]);

  useEffect(() => () => setSaveStatus("saved"), []);

  const week = weeks[Math.min(activeWeek, weeks.length - 1)];
  const wIdx = weeks.indexOf(week);

  const updateWeek = (patch: Partial<EditorWeek>) => setWeeks((ws) => ws.map((w, i) => (i === wIdx ? { ...w, ...patch } : w)));
  const updateDay = (dayKey: string, fn: (d: EditorDay) => EditorDay) =>
    setWeeks((ws) => ws.map((w, i) => (i === wIdx ? { ...w, days: w.days.map((d) => (d.key === dayKey ? fn(d) : d)) } : w)));

  const addDay = (day_index: number) =>
    updateWeek({ days: [...week.days, { key: newKey(), day_index, name: "", is_rest: false, notes: "", circuits: [], exercises: [] }].sort((a, b) => a.day_index - b.day_index) });

  const copyDay = (day: EditorDay, targetWeek: number, targetDay: number) =>
    setWeeks((ws) =>
      ws.map((w, i) =>
        i === targetWeek
          ? { ...w, days: [...w.days.filter((d) => d.day_index !== targetDay), cloneDay(day, targetDay)].sort((a, b) => a.day_index - b.day_index) }
          : w,
      ),
    );

  const statusLabel =
    status === "saving" ? t("training.editor.saving")
    : status === "dirty" ? t("training.editor.unsaved")
    : status === "error" ? `${t("training.editor.saveError")}: ${t((saveError ?? "errors.generic") as MessageKey)}`
    : t("training.editor.saved");

  return (
    <div className="space-y-4">
      <div className="sticky top-0 z-10 -mx-1 flex flex-wrap items-center gap-2 bg-bg/95 px-1 py-2 backdrop-blur">
        <div role="tablist" aria-label={t("training.programs")} className="flex min-w-0 flex-1 flex-wrap gap-1">
          {weeks.map((w, i) => (
            <button key={w.key} role="tab" type="button" aria-selected={i === wIdx} onClick={() => setActiveWeek(i)}
              className={cn("min-h-11 whitespace-nowrap rounded-lg border px-3 text-sm", i === wIdx ? "border-gold text-fg" : "border-line text-fg-3 hover:text-fg")}>
              {w.label || t("training.editor.week", { n: i + 1 })}{w.is_deload ? " · D" : ""}
            </button>
          ))}
          <Button size="sm" variant="ghost" onClick={() => { setWeeks((ws) => [...ws, { key: newKey(), label: "", phase: "", is_deload: false, days: [] }]); setActiveWeek(weeks.length); }} disabled={weeks.length >= 52}>
            <Plus className="size-4" aria-hidden />{t("training.editor.addWeek")}
          </Button>
        </div>
        <p role="status" aria-live="polite" className={cn("text-xs", status === "error" ? "text-danger" : "text-fg-3")}>
          {statusLabel}
          {status === "error" && <button type="button" className="ml-2 underline" onClick={save}>{t("errors.tryAgain")}</button>}
        </p>
      </div>

      <Card className="grid gap-3 p-4 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end">
        <label className="space-y-1 text-sm">
          <span className="text-fg-2">{t("training.editor.weekLabel")}</span>
          <Input value={week.label} maxLength={80} placeholder={t("training.editor.week", { n: wIdx + 1 })} onChange={(e) => updateWeek({ label: e.target.value })} />
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-fg-2">{t("training.editor.phase")}</span>
          <Input value={week.phase} maxLength={80} placeholder={t("training.editor.phasePlaceholder")} onChange={(e) => updateWeek({ phase: e.target.value })} />
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm text-fg-2">
          <input type="checkbox" checked={week.is_deload} onChange={(e) => updateWeek({ is_deload: e.target.checked })} className="accent-[var(--cw-accent)]" />
          {t("training.editor.deload")}
        </label>
        <div className="flex gap-1">
          <Button size="sm" variant="secondary" disabled={weeks.length >= 52}
            onClick={() => { setWeeks((ws) => [...ws.slice(0, wIdx + 1), cloneWeek(week), ...ws.slice(wIdx + 1)]); setActiveWeek(wIdx + 1); }}>
            <Copy className="size-4" aria-hidden />{t("training.editor.duplicateWeek")}
          </Button>
          <Button size="sm" variant="ghost" aria-label={t("training.editor.removeWeek")} disabled={weeks.length <= 1}
            onClick={() => { setWeeks((ws) => ws.filter((_, i) => i !== wIdx)); setActiveWeek(Math.max(0, wIdx - 1)); }}>
            <Trash2 className="size-4" aria-hidden />
          </Button>
        </div>
      </Card>

      <div className="space-y-3">
        {[0, 1, 2, 3, 4, 5, 6].map((di) => {
          const day = week.days.find((d) => d.day_index === di);
          if (!day) {
            return (
              <div key={di} data-testid={`empty-day-${di}`} className="flex min-h-14 items-center justify-between rounded-xl border border-dashed border-line px-4">
                <span className="text-sm text-fg-3">{t(`training.weekdays.${di}` as MessageKey)}</span>
                <Button size="sm" variant="ghost" onClick={() => addDay(di)}><Plus className="size-4" aria-hidden />{t("training.editor.addDay")}</Button>
              </div>
            );
          }
          return (
            <DayEditor
              key={day.key}
              day={day}
              weeksCount={weeks.length}
              weekIndex={wIdx}
              onChange={(fn) => updateDay(day.key, fn)}
              onRemove={() => updateWeek({ days: week.days.filter((d) => d.key !== day.key) })}
              onCopy={(tw, td) => copyDay(day, tw, td)}
              onAddExercise={() => setPickerFor(day.key)}
            />
          );
        })}
      </div>

      <ExercisePicker
        open={pickerFor !== null}
        onClose={() => setPickerFor(null)}
        search={searchExercisesAction}
        loadInfo={exerciseInfoForStaffAction}
        onPick={(hit) => {
          if (!pickerFor) return;
          const ex: EditorExercise = {
            key: newKey(), exercise_id: hit.id, name: hit.name, measure: hit.measure, group_key: "", set_type: "work",
            warmup_sets: 0, sets: 3, reps_min: hit.measure.includes("reps") ? 8 : null, reps_max: hit.measure.includes("reps") ? 12 : null,
            weight_kg: null, rest_seconds: 90, tempo: "", rpe: null, rir: null,
            duration_seconds: hit.measure.includes("time") ? 60 : null, distance_m: hit.measure.includes("distance") ? 1000 : null, notes: "",
          };
          updateDay(pickerFor, (d) => ({ ...d, exercises: [...d.exercises, ex].slice(0, 40) }));
        }}
      />
    </div>
  );
}

function DayEditor({
  day, weeksCount, weekIndex, onChange, onRemove, onCopy, onAddExercise,
}: {
  day: EditorDay; weeksCount: number; weekIndex: number;
  onChange: (fn: (d: EditorDay) => EditorDay) => void; onRemove: () => void;
  onCopy: (week: number, day: number) => void; onAddExercise: () => void;
}) {
  const { t } = useT();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const [copyTarget, setCopyTarget] = useState("");

  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    onChange((d) => {
      const from = d.exercises.findIndex((x) => x.key === e.active.id);
      const to = d.exercises.findIndex((x) => x.key === e.over!.id);
      return { ...d, exercises: arrayMove(d.exercises, from, to) };
    });
  };
  const move = (i: number, dir: -1 | 1) => onChange((d) => ({ ...d, exercises: arrayMove(d.exercises, i, i + dir) }));
  const updateEx = (key: string, patch: Partial<EditorExercise>) =>
    onChange((d) => ({ ...d, exercises: d.exercises.map((x) => (x.key === key ? { ...x, ...patch } : x)) }));

  return (
    <Card className="p-4" data-testid={`day-${day.day_index}`}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="w-24 font-semibold text-gold">{t(`training.weekdays.${day.day_index}` as MessageKey)}</h3>
        <label className="sr-only" htmlFor={`dn-${day.key}`}>{t("training.editor.dayName")}</label>
        <Input id={`dn-${day.key}`} className="h-10 min-w-40 flex-1" value={day.name} maxLength={80} placeholder={t("training.editor.dayNamePlaceholder")}
          onChange={(e) => onChange((d) => ({ ...d, name: e.target.value }))} />
        <label className="flex min-h-11 items-center gap-2 text-sm text-fg-2">
          <input type="checkbox" checked={day.is_rest} onChange={(e) => onChange((d) => ({ ...d, is_rest: e.target.checked }))} className="accent-[var(--cw-accent)]" />
          {t("training.editor.restDay")}
        </label>
        <div className="flex items-center gap-1">
          <label className="sr-only" htmlFor={`cp-${day.key}`}>{t("training.editor.copyDayTo")}</label>
          <Select id={`cp-${day.key}`} className="h-10 w-44" value={copyTarget} onChange={(e) => setCopyTarget(e.target.value)}>
            <option value="">{t("training.editor.copyDayTo")}</option>
            {Array.from({ length: weeksCount }, (_, w) =>
              [0, 1, 2, 3, 4, 5, 6].filter((d) => !(w === weekIndex && d === day.day_index)).map((d) => (
                <option key={`${w}-${d}`} value={`${w}-${d}`}>{t("training.editor.week", { n: w + 1 })} · {t(`training.weekdaysShort.${d}` as MessageKey)}</option>
              )),
            )}
          </Select>
          <Button size="sm" variant="secondary" disabled={!copyTarget}
            onClick={() => { const [w, d] = copyTarget.split("-").map(Number); onCopy(w, d); setCopyTarget(""); }}>
            {t("training.editor.copy")}
          </Button>
          <Button size="sm" variant="ghost" aria-label={t("training.editor.removeDay")} onClick={onRemove}><Trash2 className="size-4" aria-hidden /></Button>
        </div>
      </div>

      {!day.is_rest && (
        <>
          {day.exercises.length === 0 && <p className="mt-3 text-sm text-fg-3">{t("training.editor.noExercises")}</p>}
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={day.exercises.map((e) => e.key)} strategy={verticalListSortingStrategy}>
              <ol className="mt-3 space-y-2">
                {day.exercises.map((e, i) => (
                  <ExerciseRow key={e.key} ex={e} index={i} count={day.exercises.length} circuit={circuitOf(day, e)}
                    onChange={(p) => updateEx(e.key, p)}
                    onMove={(dir) => move(i, dir)}
                    onRemove={() => onChange((d) => ({ ...d, exercises: d.exercises.filter((x) => x.key !== e.key) }))} />
                ))}
              </ol>
            </SortableContext>
          </DndContext>
          {day.circuits.map((c) => (
            <CircuitEditor key={c.key} circuit={c} day={day}
              onChange={(patch) => onChange((d) => ({ ...d, circuits: d.circuits.map((x) => (x.key === c.key ? normalizeCircuit({ ...x, ...patch }) : x)) }))}
              onToggle={(exKey, on) => onChange((d) => ({ ...d, exercises: d.exercises.map((x) => (x.key === exKey ? { ...x, group_key: on ? c.key : "" } : x)) }))}
              onRemove={() => onChange((d) => ({
                ...d,
                circuits: d.circuits.filter((x) => x.key !== c.key),
                exercises: d.exercises.map((x) => (x.group_key === c.key ? { ...x, group_key: "" } : x)),
              }))} />
          ))}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={onAddExercise} disabled={day.exercises.length >= 40}>
              <Plus className="size-4" aria-hidden />{t("training.editor.addExercise")}
            </Button>
            <Button size="sm" variant="ghost" data-testid="circuit-add" disabled={day.circuits.length >= 8 || day.exercises.length === 0}
              onClick={() => onChange((d) => {
                const key = nextCircuitKey([...d.circuits.map((c) => c.key), ...d.exercises.map((e) => e.group_key).filter(Boolean)]);
                // Übungen ohne Gruppe direkt aufnehmen – das ist der häufigste Fall
                return {
                  ...d,
                  circuits: [...d.circuits, { key, ...DEFAULT_CIRCUIT.circuit }],
                  exercises: d.exercises.map((e) => (e.group_key ? e : { ...e, group_key: key })),
                };
              })}>
              <Repeat className="size-4" aria-hidden />{t("circuit.builder.add")}
            </Button>
          </div>
        </>
      )}
      <label className="mt-3 block text-sm">
        <span className="sr-only">{t("training.editor.dayNotes")}</span>
        <Textarea className="min-h-11" rows={1} maxLength={2000} value={day.notes} placeholder={t("training.editor.dayNotes")}
          onChange={(e) => onChange((d) => ({ ...d, notes: e.target.value }))} />
      </label>
    </Card>
  );
}

const toNum = (v: string, int = true) => {
  if (v.trim() === "") return null;
  const n = int ? parseInt(v, 10) : parseFloat(v.replace(",", "."));
  return Number.isFinite(n) ? n : null;
};

function NumField({ label, value, onChange, step = 1, min = 0, max, int = true, width = "w-20" }: {
  label: string; value: number | null; onChange: (v: number | null) => void; step?: number; min?: number; max?: number; int?: boolean; width?: string;
}) {
  return (
    <label className={cn("flex flex-col gap-0.5 text-[11px] text-fg-3", width)}>
      {label}
      <Input className="h-10 px-2" type="number" inputMode={int ? "numeric" : "decimal"} step={step} min={min} max={max}
        value={value ?? ""} onChange={(e) => onChange(toNum(e.target.value, int))} />
    </label>
  );
}

function CircuitEditor({ circuit: c, day, onChange, onToggle, onRemove }: {
  circuit: CircuitConfig; day: EditorDay;
  onChange: (patch: Partial<CircuitConfig>) => void; onToggle: (exKey: string, on: boolean) => void; onRemove: () => void;
}) {
  const { t } = useT();
  const members = day.exercises.filter((e) => e.group_key === c.key);
  const planned = plannedSeconds(c, members.map((e) => e.duration_seconds));
  return (
    <section className="mt-3 rounded-lg border border-gold/40 bg-gold/5 p-3" data-testid={`circuit-${c.key}`} aria-label={t("circuit.label", { key: c.key })}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-semibold text-gold">{t("circuit.label", { key: c.key })}</h4>
        <Button size="sm" variant="ghost" onClick={onRemove}><Trash2 className="size-4" aria-hidden />{t("circuit.builder.remove")}</Button>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2" role="radiogroup" aria-label={t("circuit.builder.mode")}>
        {CIRCUIT_MODES.map((m) => (
          <button key={m} type="button" role="radio" aria-checked={c.mode === m}
            onClick={() => onChange({ ...DEFAULT_CIRCUIT[m], key: c.key })}
            className={cn("min-h-11 rounded-lg border px-2 text-sm font-medium", c.mode === m ? "border-gold bg-gold/15 text-gold" : "border-line hover:border-gold/60")}>
            {t(`circuit.modes.${m}`)}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-fg-3">{t(`circuit.modeHints.${c.mode}`)}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {c.mode !== "amrap" && <NumField label={t("circuit.builder.rounds")} value={c.rounds} min={1} max={20} onChange={(v) => onChange({ rounds: v ?? 1 })} width="w-20" />}
        {c.mode === "amrap" && <NumField label={t("circuit.builder.timeCap")} value={Math.round((c.time_cap_s ?? 600) / 60)} min={1} max={120} onChange={(v) => onChange({ time_cap_s: (v ?? 1) * 60 })} width="w-28" />}
        {c.mode === "emom" && <NumField label={t("circuit.builder.interval")} value={c.interval_s} min={10} max={600} step={5} onChange={(v) => onChange({ interval_s: v ?? 60 })} width="w-28" />}
        {c.mode !== "emom" && <NumField label={t("circuit.builder.restExercise")} value={c.rest_exercise_s} max={600} step={5} onChange={(v) => onChange({ rest_exercise_s: v ?? 0 })} width="w-40" />}
        {c.mode !== "emom" && <NumField label={t("circuit.builder.restRound")} value={c.rest_round_s} max={1800} step={15} onChange={(v) => onChange({ rest_round_s: v ?? 0 })} width="w-40" />}
      </div>
      <fieldset className="mt-3">
        <legend className="text-xs text-fg-3">{t("circuit.builder.members")}</legend>
        <ul className="mt-1 space-y-1">
          {day.exercises.map((e, i) => {
            const other = e.group_key && e.group_key !== c.key;
            return (
              <li key={e.key}>
                <label className={cn("flex min-h-11 items-center gap-2 text-sm", other && "text-fg-3")}>
                  <input type="checkbox" className="size-4 accent-[var(--cw-accent)]" checked={e.group_key === c.key}
                    onChange={(ev) => onToggle(e.key, ev.target.checked)} />
                  <span className="min-w-0 [overflow-wrap:anywhere]">{i + 1}. {e.name}{other ? ` (${e.group_key})` : ""}</span>
                </label>
              </li>
            );
          })}
        </ul>
        {!members.length && <p className="text-xs text-warning">{t("circuit.builder.noMembers")}</p>}
      </fieldset>
      <p className="mt-2 text-xs text-fg-2">{planned == null ? t("circuit.builder.plannedOpen") : t("circuit.builder.planned", { time: formatDuration(planned) })}</p>
    </section>
  );
}

function ExerciseRow({ ex, index, count, circuit, onChange, onMove, onRemove }: {
  ex: EditorExercise; index: number; count: number; circuit: CircuitConfig | null;
  onChange: (p: Partial<EditorExercise>) => void; onMove: (dir: -1 | 1) => void; onRemove: () => void;
}) {
  const { t } = useT();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: ex.key });
  const style = { transform: CSS.Transform.toString(transform), transition };
  const reps = ex.measure.includes("reps");
  const time = ex.measure.includes("time");
  const dist = ex.measure.includes("distance");
  const weight = ex.measure === "reps_weight";

  return (
    <li ref={setNodeRef} style={style} className={cn("rounded-lg border border-line bg-bg-2 p-3", isDragging && "relative z-10 border-gold shadow-lg")}>
      <div className="flex items-center gap-2">
        <button type="button" className="flex size-10 cursor-grab touch-none items-center justify-center rounded text-fg-3 hover:text-fg active:cursor-grabbing"
          aria-label={t("training.editor.dragHandle")} {...attributes} {...listeners}>
          <GripVertical className="size-4" aria-hidden />
        </button>
        <span className="min-w-0 flex-1 font-medium text-fg [overflow-wrap:anywhere]">{circuit && <span className="mr-1 text-gold">{circuit.key}</span>}{index + 1}. {ex.name}</span>
        <Button size="sm" variant="ghost" aria-label={t("training.editor.moveUp")} disabled={index === 0} onClick={() => onMove(-1)}><ChevronUp className="size-4" aria-hidden /></Button>
        <Button size="sm" variant="ghost" aria-label={t("training.editor.moveDown")} disabled={index === count - 1} onClick={() => onMove(1)}><ChevronDown className="size-4" aria-hidden /></Button>
        <Button size="sm" variant="ghost" aria-label={t("training.editor.removeExercise")} onClick={onRemove}><Trash2 className="size-4" aria-hidden /></Button>
      </div>
      {circuit && <p className="mt-1 text-xs text-gold">{t("circuit.builder.inCircuit", { key: circuit.key })}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        {!circuit && <NumField label={t("training.editor.sets")} value={ex.sets} min={1} max={20} onChange={(v) => onChange({ sets: v ?? 1 })} width="w-16" />}
        {!circuit && <NumField label={t("training.editor.warmupSets")} value={ex.warmup_sets} max={10} onChange={(v) => onChange({ warmup_sets: v ?? 0 })} width="w-20" />}
        {reps && <NumField label={t("training.editor.repsMin")} value={ex.reps_min} max={200} onChange={(v) => onChange({ reps_min: v })} width="w-16" />}
        {reps && <NumField label={t("training.editor.repsMax")} value={ex.reps_max} max={200} onChange={(v) => onChange({ reps_max: v })} width="w-16" />}
        {weight && <NumField label={t("training.editor.weight")} value={ex.weight_kg} step={0.5} max={1999} int={false} onChange={(v) => onChange({ weight_kg: v })} />}
        {(time || circuit) && (
          <span title={circuit && !time ? t("circuit.builder.workTimeHint") : undefined}>
            <NumField label={circuit && !time ? t("circuit.builder.workTime") : t("training.editor.duration")} value={ex.duration_seconds} max={86400} onChange={(v) => onChange({ duration_seconds: v })} />
          </span>
        )}
        {dist && <NumField label={t("training.editor.distance")} value={ex.distance_m} max={1000000} onChange={(v) => onChange({ distance_m: v })} width="w-24" />}
        {!circuit && <NumField label={t("training.editor.rest")} value={ex.rest_seconds} max={1800} step={15} onChange={(v) => onChange({ rest_seconds: v })} />}
        <NumField label={t("training.editor.rpe")} value={ex.rpe} min={1} max={10} step={0.5} int={false} onChange={(v) => onChange({ rpe: v })} width="w-16" />
        <NumField label={t("training.editor.rir")} value={ex.rir} max={10} onChange={(v) => onChange({ rir: v })} width="w-16" />
        <label className="flex w-20 flex-col gap-0.5 text-[11px] text-fg-3">
          {t("training.editor.tempo")}
          <Input className="h-10 px-2 uppercase" value={ex.tempo} maxLength={4} pattern="[0-9Xx]{4}" title={t("training.editor.tempoHint")}
            onChange={(e) => onChange({ tempo: e.target.value.toUpperCase().replace(/[^0-9X]/g, "") })} />
        </label>
        <label className="flex w-36 flex-col gap-0.5 text-[11px] text-fg-3">
          {t("training.editor.setType")}
          <Select className="h-10" value={ex.set_type} onChange={(e) => onChange({ set_type: e.target.value as SetType })}>
            {SET_TYPES.map((s) => <option key={s} value={s}>{t(`training.setTypes.${s}` as MessageKey)}</option>)}
          </Select>
        </label>
        <label className="flex w-20 flex-col gap-0.5 text-[11px] text-fg-3" title={t("training.editor.groupHint")}>
          {t("training.editor.group")}
          <Input className="h-10 px-2 uppercase" value={ex.group_key} maxLength={2} onChange={(e) => onChange({ group_key: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") })} />
        </label>
      </div>
      <label className="mt-2 block">
        <span className="sr-only">{t("training.editor.notes")}</span>
        <Input className="h-10" value={ex.notes} maxLength={1000} placeholder={t("training.editor.notes")} onChange={(e) => onChange({ notes: e.target.value })} />
      </label>
    </li>
  );
}
