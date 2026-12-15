/**
 * Eigene Zirkel von Kunden/Selbst-Trackern (Tabelle client_circuits): Name, Einstellungen, Übungen.
 * Die Form entspricht den Check-Funktionen der Datenbank (private.valid_own_circuit_exercises).
 */
import { z } from "zod";
import { circuitConfigSchema } from "@/lib/workout/circuit";

export const OWN_CIRCUIT_LIMIT = 30;

export const ownCircuitExerciseSchema = z.object({
  exercise_id: z.string().uuid(),
  reps: z.number().int().min(1).max(200).nullable(),
  seconds: z.number().int().min(5).max(600).nullable(),
}).refine((e) => e.reps === null || e.seconds === null);
export type OwnCircuitExercise = z.infer<typeof ownCircuitExerciseSchema>;

export const ownCircuitSchema = z.object({
  id: z.string().uuid().nullable(),
  name: z.string().trim().min(1).max(80),
  config: circuitConfigSchema.refine((c) => c.key === "A"),
  exercises: z.array(ownCircuitExerciseSchema).min(2).max(12),
});
export type OwnCircuitInput = z.infer<typeof ownCircuitSchema>;

export function parseOwnExercises(v: unknown): OwnCircuitExercise[] {
  const r = z.array(ownCircuitExerciseSchema).safeParse(v);
  return r.success ? r.data : [];
}

/** Anzeige der Vorgabe je Übung: „12 Wdh.“ oder „40 s“ (leer, wenn frei). */
export function ownTarget(t: unknown, e: { reps: number | null; seconds: number | null }): string {
  const tt = t as (k: string, v?: Record<string, string | number>) => string;
  if (e.seconds) return tt("circuit.tracker.seconds", { seconds: e.seconds });
  if (e.reps) return tt("circuit.tracker.reps", { reps: e.reps });
  return "";
}
