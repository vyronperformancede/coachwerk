"use client";

import { useState } from "react";
import { Repeat } from "lucide-react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { NumberInput } from "@/components/ui/number-input";
import { Input } from "@/components/ui/form";
import { CIRCUIT_MODES, DEFAULT_CIRCUIT, normalizeCircuit, type CircuitConfig, type CircuitMode } from "@/lib/workout/circuit";
import type { TrackerExercise } from "@/lib/workout/tracker-model";

function Field({ label, value, onChange, min, max }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number }) {
  return (
    <label className="block min-w-0 space-y-1 text-sm">
      <span className="text-fg-2">{label}</span>
      <NumberInput integer min={min} max={max} value={value} onValue={onChange} className="h-11 w-full tabular-nums" />
    </label>
  );
}

/** Zirkel im laufenden (freien) Training aus vorhandenen Übungen bilden – z. B. für Selbst-Tracker ohne Plan. */
export function CircuitCreator({ exercises, onCreate }: {
  /** Übungen, die noch zu keinem Zirkel gehören */
  exercises: TrackerExercise[];
  onCreate: (config: Omit<CircuitConfig, "key">, exerciseKeys: string[], workSeconds: number | null) => void;
}) {
  const { t } = useT();
  const [mode, setMode] = useState<CircuitMode>("circuit");
  const [cfg, setCfg] = useState<Omit<CircuitConfig, "key">>(DEFAULT_CIRCUIT.circuit);
  const [picked, setPicked] = useState<string[]>(() => exercises.map((e) => e.key));
  const [workText, setWorkText] = useState("");
  const parsedWork = parseInt(workText, 10);
  const workSeconds = Number.isFinite(parsedWork) && parsedWork >= 5 && parsedWork <= 600 ? parsedWork : null;
  const set = (patch: Partial<CircuitConfig>) => setCfg((c) => normalizeCircuit({ ...c, key: "A", ...patch }));
  const ok = picked.length >= 2;

  return (
    <div className="space-y-4" data-testid="circuit-creator">
      <p className="text-sm text-fg-2">{t("circuit.tracker.createLead")}</p>
      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t("circuit.builder.mode")}>
        {CIRCUIT_MODES.map((m) => (
          <button key={m} type="button" role="radio" aria-checked={mode === m}
            onClick={() => { setMode(m); setCfg(DEFAULT_CIRCUIT[m]); }}
            className={cn("min-h-11 rounded-lg border px-2 text-sm font-medium", mode === m ? "border-gold bg-gold/15 text-gold" : "border-line hover:border-gold/60")}>
            {t(`circuit.modes.${m}`)}
          </button>
        ))}
      </div>
      <p className="text-xs text-fg-3">{t(`circuit.modeHints.${mode}`)}</p>
      <fieldset>
        <legend className="text-sm text-fg-2">{t("circuit.builder.members")}</legend>
        <ul className="mt-1 space-y-1">
          {exercises.map((e) => (
            <li key={e.key}>
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input type="checkbox" className="size-4 accent-[var(--cw-accent)]" checked={picked.includes(e.key)}
                  onChange={(ev) => setPicked((p) => (ev.target.checked ? exercises.filter((x) => p.includes(x.key) || x.key === e.key).map((x) => x.key) : p.filter((k) => k !== e.key)))} />
                <span className="min-w-0 [overflow-wrap:anywhere]">{e.name}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <div className="grid grid-cols-2 items-end gap-3">
        {mode !== "amrap" && <Field label={t("circuit.builder.rounds")} min={1} max={20} value={cfg.rounds} onChange={(v) => set({ rounds: v })} />}
        {mode === "amrap" && <Field label={t("circuit.builder.timeCap")} min={1} max={120} value={Math.round((cfg.time_cap_s ?? 600) / 60)} onChange={(v) => set({ time_cap_s: v * 60 })} />}
        {mode === "emom" && <Field label={t("circuit.builder.interval")} min={10} max={600} value={cfg.interval_s ?? 60} onChange={(v) => set({ interval_s: v })} />}
        {mode !== "emom" && <Field label={t("circuit.builder.restExercise")} min={0} max={600} value={cfg.rest_exercise_s} onChange={(v) => set({ rest_exercise_s: v })} />}
        {mode !== "emom" && <Field label={t("circuit.builder.restRound")} min={0} max={1800} value={cfg.rest_round_s} onChange={(v) => set({ rest_round_s: v })} />}
        <label className="block min-w-0 space-y-1 text-sm">
          <span className="text-fg-2">{t("circuit.tracker.workTime")}</span>
          <Input type="text" inputMode="numeric" className="h-11 w-full tabular-nums" value={workText}
            aria-invalid={(workText.trim() !== "" && workSeconds === null) || undefined}
            onChange={(e) => setWorkText(e.target.value.replace(/[^0-9]/g, "").slice(0, 3))} />
        </label>
      </div>
      <p className="text-xs text-fg-3">{t("circuit.builder.workTimeHint")}</p>
      {!ok && <p className="text-sm text-warning">{t("circuit.tracker.needTwo")}</p>}
      <Button className="w-full" disabled={!ok} data-testid="circuit-create" onClick={() => onCreate(cfg, picked, workSeconds)}>
        <Repeat className="size-4" aria-hidden />{t("circuit.tracker.createButton")}
      </Button>
    </div>
  );
}
