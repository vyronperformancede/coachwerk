"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Play, Plus, Save, Trash2, X } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Alert } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/form";
import { NumberInput } from "@/components/ui/number-input";
import { ExercisePicker, type PickerHit } from "@/components/training/exercise-picker";
import { CIRCUIT_MODES, DEFAULT_CIRCUIT, formatSeconds, normalizeCircuit, plannedSeconds, type CircuitConfig, type CircuitMode } from "@/lib/workout/circuit";
import { exerciseInfoAction, searchExercisesForClientAction } from "../actions";
import { deleteOwnCircuitAction, saveOwnCircuitAction } from "./actions";

type Kind = "reps" | "seconds" | "free";
interface Row { key: string; exercise_id: string; name: string; kind: Kind; amount: number }

export interface OwnCircuitInitial {
  id: string;
  name: string;
  config: CircuitConfig;
  exercises: { exercise_id: string; name: string; reps: number | null; seconds: number | null }[];
}

function NumField({ label, value, onChange, min, max }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number }) {
  return (
    <label className="block min-w-0 space-y-1 text-sm">
      <span className="text-fg-2">{label}</span>
      <NumberInput integer min={min} max={max} value={value} onValue={onChange} className="h-11 w-full tabular-nums" />
    </label>
  );
}

/** Eigenen Zirkel bauen: Name, Art, Runden/Pausen, Übungen mit Wiederholungen oder Zeit. Speichern zum Wiederverwenden. */
export function OwnCircuitForm({ initial }: { initial?: OwnCircuitInitial }) {
  const { t } = useT();
  const router = useRouter();
  const [name, setName] = useState(initial?.name ?? "");
  const [cfg, setCfg] = useState<CircuitConfig>(initial?.config ?? { key: "A", ...DEFAULT_CIRCUIT.circuit });
  const [rows, setRows] = useState<Row[]>(() => (initial?.exercises ?? []).map((e) => ({
    key: crypto.randomUUID(), exercise_id: e.exercise_id, name: e.name,
    kind: e.seconds ? "seconds" : e.reps ? "reps" : "free", amount: e.seconds ?? e.reps ?? 10,
  })));
  const [picker, setPicker] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, start] = useTransition();

  const set = (patch: Partial<CircuitConfig>) => setCfg((c) => normalizeCircuit({ ...c, ...patch, key: "A" }));
  const setMode = (m: CircuitMode) => setCfg({ key: "A", ...DEFAULT_CIRCUIT[m] });
  const updateRow = (key: string, patch: Partial<Row>) => setRows((r) => r.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  const move = (i: number, d: -1 | 1) => setRows((r) => {
    const j = i + d;
    if (j < 0 || j >= r.length) return r;
    const n = [...r];
    [n[i], n[j]] = [n[j], n[i]];
    return n;
  });
  const secs = plannedSeconds(cfg, rows.map((r) => (r.kind === "seconds" ? r.amount : null)));
  const valid = name.trim().length > 0 && rows.length >= 2;

  function save(thenStart: boolean) {
    setError(null);
    start(async () => {
      const res = await saveOwnCircuitAction({
        id: initial?.id ?? null,
        name: name.trim(),
        config: cfg,
        exercises: rows.map((r) => ({
          exercise_id: r.exercise_id,
          reps: r.kind === "reps" ? r.amount : null,
          seconds: r.kind === "seconds" ? r.amount : null,
        })),
      });
      if (!res.ok) { setError(res.error); return; }
      router.push(thenStart ? `/kunde/training/session?own=${res.id}` : "/kunde/training");
      router.refresh();
    });
  }

  function remove() {
    if (!initial) return;
    if (!confirmDelete) { setConfirmDelete(true); return; }
    start(async () => {
      await deleteOwnCircuitAction(initial.id);
      router.push("/kunde/training");
      router.refresh();
    });
  }

  return (
    <div className="space-y-5" data-testid="own-circuit-form">
      <label className="block space-y-1 text-sm">
        <span className="text-fg-2">{t("circuit.own.name")}</span>
        <Input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder={t("circuit.own.namePlaceholder")} data-testid="own-circuit-name" />
      </label>

      <div className="space-y-2">
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t("circuit.builder.mode")}>
          {CIRCUIT_MODES.map((m) => (
            <button key={m} type="button" role="radio" aria-checked={cfg.mode === m} onClick={() => setMode(m)}
              className={cn("min-h-11 rounded-lg border px-2 text-sm font-medium", cfg.mode === m ? "border-gold bg-gold/15 text-gold" : "border-line hover:border-gold/60")}>
              {t(`circuit.modes.${m}`)}
            </button>
          ))}
        </div>
        <p className="text-xs text-fg-3">{t(`circuit.modeHints.${cfg.mode}`)}</p>
      </div>

      <div className="grid grid-cols-2 items-end gap-3">
        {cfg.mode !== "amrap" && <NumField label={t("circuit.builder.rounds")} min={1} max={20} value={cfg.rounds} onChange={(v) => set({ rounds: v })} />}
        {cfg.mode === "amrap" && <NumField label={t("circuit.builder.timeCap")} min={1} max={120} value={Math.round((cfg.time_cap_s ?? 600) / 60)} onChange={(v) => set({ time_cap_s: v * 60 })} />}
        {cfg.mode === "emom" && <NumField label={t("circuit.builder.interval")} min={10} max={600} value={cfg.interval_s ?? 60} onChange={(v) => set({ interval_s: v })} />}
        {cfg.mode !== "emom" && <NumField label={t("circuit.builder.restExercise")} min={0} max={600} value={cfg.rest_exercise_s} onChange={(v) => set({ rest_exercise_s: v })} />}
        {cfg.mode !== "emom" && <NumField label={t("circuit.builder.restRound")} min={0} max={1800} value={cfg.rest_round_s} onChange={(v) => set({ rest_round_s: v })} />}
      </div>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">{t("circuit.builder.members")}</h2>
        {rows.length === 0 && <p className="text-sm text-fg-3">{t("circuit.own.empty")}</p>}
        <ol className="space-y-2">
          {rows.map((r, i) => (
            <li key={r.key} className="rounded-lg border border-line bg-surface-2 p-3" data-testid="own-circuit-row">
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 text-sm font-medium [overflow-wrap:anywhere]">{i + 1}. {r.name}</p>
                <div className="flex shrink-0">
                  <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={t("circuit.own.up")}
                    className="flex size-9 items-center justify-center rounded-lg hover:bg-surface disabled:opacity-30"><ArrowUp className="size-4" aria-hidden /></button>
                  <button type="button" onClick={() => move(i, 1)} disabled={i === rows.length - 1} aria-label={t("circuit.own.down")}
                    className="flex size-9 items-center justify-center rounded-lg hover:bg-surface disabled:opacity-30"><ArrowDown className="size-4" aria-hidden /></button>
                  <button type="button" onClick={() => setRows((x) => x.filter((y) => y.key !== r.key))} aria-label={t("circuit.own.removeExercise")}
                    className="flex size-9 items-center justify-center rounded-lg hover:bg-surface"><X className="size-4" aria-hidden /></button>
                </div>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <label className="min-w-0 text-sm">
                  <span className="sr-only">{t("circuit.own.kind")}</span>
                  <Select value={r.kind} className="h-11 w-full"
                    onChange={(e) => { const k = e.target.value as Kind; updateRow(r.key, { kind: k, amount: k === "seconds" ? 40 : 10 }); }}>
                    {(["reps", "seconds", "free"] as const).map((k) => <option key={k} value={k}>{t(`circuit.own.kinds.${k}` as MessageKey)}</option>)}
                  </Select>
                </label>
                {r.kind !== "free" && (
                  <label className="min-w-0 text-sm">
                    <span className="sr-only">{t(`circuit.own.kinds.${r.kind}` as MessageKey)}</span>
                    <NumberInput integer min={r.kind === "seconds" ? 5 : 1} max={r.kind === "seconds" ? 600 : 200} value={r.amount}
                      onValue={(v) => updateRow(r.key, { amount: v })} className="h-11 w-full tabular-nums" />
                  </label>
                )}
              </div>
            </li>
          ))}
        </ol>
        {rows.length < 12 && (
          <Button variant="secondary" className="w-full" onClick={() => setPicker(true)} data-testid="own-circuit-add">
            <Plus className="size-4" aria-hidden />{t("workout.addExercise")}
          </Button>
        )}
      </section>

      <p className="text-sm text-fg-2">{secs ? t("circuit.builder.planned", { time: formatSeconds(secs) }) : t("circuit.builder.plannedOpen")}</p>

      {error && <Alert tone="warning">{t(error as MessageKey)}</Alert>}
      {!valid && <p className="text-xs text-fg-3">{t("circuit.own.needs")}</p>}

      <div className="grid gap-2 sm:grid-cols-2">
        <Button disabled={!valid || pending} onClick={() => save(true)} data-testid="own-circuit-save-start">
          <Play className="size-4" aria-hidden />{t("circuit.own.saveStart")}
        </Button>
        <Button variant="secondary" disabled={!valid || pending} onClick={() => save(false)} data-testid="own-circuit-save">
          <Save className="size-4" aria-hidden />{t("circuit.own.save")}
        </Button>
      </div>
      {initial && (
        <Button variant="ghost" className="w-full text-danger" disabled={pending} onClick={remove} data-testid="own-circuit-delete">
          <Trash2 className="size-4" aria-hidden />{confirmDelete ? t("circuit.own.confirmDelete") : t("circuit.own.delete")}
        </Button>
      )}

      <ExercisePicker
        open={picker}
        onClose={() => setPicker(false)}
        search={searchExercisesForClientAction}
        loadInfo={exerciseInfoAction}
        inWorkout={rows.reduce<Record<string, number>>((acc, r) => { acc[r.exercise_id] = (acc[r.exercise_id] ?? 0) + 1; return acc; }, {})}
        onPick={(hit: PickerHit) => {
          setRows((r) => (r.length >= 12 ? r : [...r, {
            key: crypto.randomUUID(), exercise_id: hit.id, name: hit.name,
            kind: hit.measure === "time" || hit.measure === "time_distance" ? "seconds" : "reps",
            amount: hit.measure === "time" || hit.measure === "time_distance" ? 40 : 10,
          }]));
        }}
      />
    </div>
  );
}
