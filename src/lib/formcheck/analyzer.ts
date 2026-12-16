/**
 * Zählt Wiederholungen und sammelt Technik-Hinweise aus einer Folge von Posen (ein Aufruf je Kamerabild).
 *
 * Ablauf je Wiederholung: Startposition → Bewegung (Fortschritt > 0,3) → Umkehrpunkt (Fortschritt ≥ 1)
 * → zurück in die Startposition (Fortschritt ≤ 0,15) = eine Wiederholung. Wird der Umkehrpunkt nicht erreicht,
 * aber mindestens 45 % des Weges, gilt sie als unvollständig (Hinweis, kein Zählen).
 */
import { createRefs, frameCtx, MOVEMENTS, TOO_FAST_MS, torsoTilt, type FaultId, type Movement, type MovementId, type Refs, type RepFrame } from "./movements";
import type { Pose, View } from "./pose";

export const START_ZONE = 0.15;
export const MOVE_ZONE = 0.3;
export const PARTIAL_MIN = 0.45;
/** Anteil der Bilder einer Wiederholung, in denen ein Fehler auftreten muss (mindestens 2 Bilder) */
const FAULT_SHARE = 0.2;
const SMOOTHING = 0.5;
const ARM_AFTER_MS = 300;

export type FormStatus = "noPose" | "notVisible" | "position" | "getReady" | "ready" | "moving";

export interface RepResult { index: number; complete: boolean; faults: FaultId[]; durationMs: number }

export interface FormSnapshot {
  status: FormStatus;
  view: View | null;
  reps: number;
  cleanReps: number;
  partials: number;
  /** 0 = Startposition, 1 = Umkehrpunkt */
  progress: number;
  /** Fehler im aktuellen Bild (für die Live-Markierung) */
  liveFaults: FaultId[];
  /** Zuletzt abgeschlossene (oder unvollständige) Wiederholung */
  last: RepResult | null;
}

export interface FormSummary { reps: number; cleanReps: number; partials: number; faults: Partial<Record<FaultId, number>>; history: RepResult[] }

export class FormAnalyzer {
  readonly movement: Movement;
  private refs: Refs = createRefs();
  private smooth: number | null = null;
  private armedSince: number | null = null;
  private armed = false;
  private inRep = false;
  private reached = false;
  private maxProgress = 0;
  private repStart = 0;
  private frames: RepFrame[] = [];
  private faultFrames = new Map<FaultId, number>();
  private views = new Map<View, number>();
  private history: RepResult[] = [];
  private snapshot: FormSnapshot = { status: "noPose", view: null, reps: 0, cleanReps: 0, partials: 0, progress: 0, liveFaults: [], last: null };

  constructor(id: MovementId) {
    this.movement = MOVEMENTS[id];
  }

  /** Fortschritt 0…1 (kann außerhalb liegen) zwischen Start- und Zielwert. */
  private progressOf(v: number) {
    const { start, target } = this.movement;
    return (v - start) / (target - start);
  }

  /** Verarbeitet eine Pose (oder null, wenn keine Person erkannt wurde). t in Millisekunden. */
  update(pose: Pose | null, t: number, aspect: number): FormSnapshot {
    if (!pose) {
      this.armedSince = null;
      return this.set({ status: "noPose", view: null, liveFaults: [] });
    }
    const c = frameCtx(pose, aspect, this.refs);
    const m = this.movement.measure(c);
    if (m.value === null) {
      this.armedSince = null;
      return this.set({ status: m.status ?? "getReady", view: c.view, liveFaults: [] });
    }
    this.smooth = this.smooth === null ? m.value : this.smooth + SMOOTHING * (m.value - this.smooth);
    const progress = this.progressOf(this.smooth);

    // Erst nach kurzer Zeit in der Startposition „scharf“ schalten
    if (!this.armed) {
      if (progress <= START_ZONE) {
        this.armedSince ??= t;
        if (t - this.armedSince >= ARM_AFTER_MS) this.armed = true;
      } else this.armedSince = null;
      return this.set({ status: this.armed ? "ready" : "getReady", view: c.view, progress: clamp01(progress), liveFaults: [] });
    }

    const live = this.movement.checks
      .filter((ch) => (ch.view === "any" || ch.view === c.view) && (ch.phase === "moving" || progress >= 0.7))
      .filter((ch) => ch.fault(c))
      .map((ch) => ch.id);

    if (!this.inRep && progress > MOVE_ZONE) {
      this.inRep = true;
      this.reached = false;
      this.maxProgress = progress;
      this.repStart = t;
      this.frames = [];
      this.faultFrames.clear();
      this.views.clear();
    }

    if (this.inRep) {
      this.maxProgress = Math.max(this.maxProgress, progress);
      if (progress >= 1) this.reached = true;
      this.frames.push({ t, progress, torsoTilt: torsoTiltSafe(c) });
      this.views.set(c.view, (this.views.get(c.view) ?? 0) + 1);
      for (const f of live) this.faultFrames.set(f, (this.faultFrames.get(f) ?? 0) + 1);
      if (progress <= START_ZONE) return this.finishRep(t, c.view, live);
    }
    return this.set({ status: this.inRep ? "moving" : "ready", view: c.view, progress: clamp01(progress), liveFaults: live });
  }

  private finishRep(t: number, view: View, live: FaultId[]): FormSnapshot {
    this.inRep = false;
    const durationMs = t - this.repStart;
    const need = Math.max(2, Math.ceil(this.frames.length * FAULT_SHARE));
    const faults = [...this.faultFrames.entries()].filter(([, n]) => n >= need).map(([id]) => id);
    // Überwiegende Perspektive der Wiederholung für Wiederholungs-Prüfungen
    const repView = [...this.views.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? view;
    for (const rc of this.movement.repChecks) {
      if ((rc.view === "any" || rc.view === repView) && rc.fault(this.frames, repView)) faults.push(rc.id);
    }
    let { reps, cleanReps, partials } = this.snapshot;
    let result: RepResult | null = null;
    if (this.reached) {
      if (durationMs < TOO_FAST_MS) faults.push("tooFast");
      reps += 1;
      if (faults.length === 0) cleanReps += 1;
      result = { index: reps, complete: true, faults, durationMs };
    } else if (this.maxProgress >= PARTIAL_MIN) {
      partials += 1;
      result = { index: reps, complete: false, faults: [this.movement.partialFault, ...faults], durationMs };
    }
    if (result) this.history.push(result);
    return this.set({ status: "ready", view, reps, cleanReps, partials, progress: 0, liveFaults: live, last: result ?? this.snapshot.last });
  }

  private set(patch: Partial<FormSnapshot>): FormSnapshot {
    this.snapshot = { ...this.snapshot, ...patch };
    return this.snapshot;
  }

  get state(): FormSnapshot {
    return this.snapshot;
  }

  summary(): FormSummary {
    const faults: Partial<Record<FaultId, number>> = {};
    for (const r of this.history) for (const f of r.faults) faults[f] = (faults[f] ?? 0) + 1;
    const { reps, cleanReps, partials } = this.snapshot;
    return { reps, cleanReps, partials, faults, history: [...this.history] };
  }
}

function torsoTiltSafe(c: Parameters<typeof torsoTilt>[0]): number | null {
  try {
    return torsoTilt(c);
  } catch {
    return null;
  }
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
