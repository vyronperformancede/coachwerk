import { z } from "zod";
import { circuitListSchema, circuitResultSchema } from "@/lib/workout/circuit";

export const MUSCLES = ["chest", "back", "shoulders", "biceps", "triceps", "forearms", "quadriceps", "hamstrings", "glutes", "calves", "abs", "full_body", "mobility", "cardio", "rehab_general"] as const;
export const EQUIPMENTS = ["barbell", "dumbbell", "cable", "machine", "bodyweight", "kettlebell", "band", "smith_machine", "trx", "other"] as const;
export const MEASURES = ["reps_weight", "reps", "time", "distance", "time_distance"] as const;
export const SET_TYPES = ["warmup", "work", "drop", "cluster", "rest_pause", "amrap", "backoff"] as const;

export type Muscle = (typeof MUSCLES)[number];
export type Equipment = (typeof EQUIPMENTS)[number];
export type Measure = (typeof MEASURES)[number];
export type SetType = (typeof SET_TYPES)[number];

const optInt = (min: number, max: number) => z.number().int().min(min).max(max).nullable().optional();
const optNum = (min: number, max: number) => z.number().min(min).max(max).nullable().optional();
const optText = (max: number) => z.string().trim().max(max).nullable().optional();

export const plannedExerciseSchema = z
  .object({
    exercise_id: z.string().uuid(),
    group_key: z.string().trim().max(8).regex(/^[A-Za-z0-9]*$/).nullable().optional(),
    set_type: z.enum(SET_TYPES).default("work"),
    warmup_sets: z.number().int().min(0).max(10).default(0),
    sets: z.number().int().min(1).max(20).default(3),
    reps_min: optInt(0, 200),
    reps_max: optInt(0, 200),
    weight_kg: optNum(0, 1999),
    rest_seconds: optInt(0, 1800),
    tempo: z.string().trim().regex(/^[0-9X]{4}$/).nullable().optional().or(z.literal("")),
    rpe: optNum(1, 10),
    rir: optInt(0, 10),
    duration_seconds: optInt(0, 86400),
    distance_m: optInt(0, 1000000),
    notes: optText(1000),
  })
  .refine((e) => e.reps_min == null || e.reps_max == null || e.reps_max >= e.reps_min, { path: ["reps_max"] });

export const programDaySchema = z.object({
  day_index: z.number().int().min(0).max(6),
  name: optText(80),
  is_rest: z.boolean().default(false),
  notes: optText(2000),
  /** Zirkel-Einstellungen je Übungsgruppe (group_key) */
  circuits: circuitListSchema.default([]),
  exercises: z.array(plannedExerciseSchema).max(40),
});

export const programWeekSchema = z.object({
  label: optText(80),
  phase: optText(80),
  is_deload: z.boolean().default(false),
  days: z.array(programDaySchema).max(7).refine((ds) => new Set(ds.map((d) => d.day_index)).size === ds.length),
});

export const programStructureSchema = z.array(programWeekSchema).max(52);
export type ProgramStructure = z.infer<typeof programStructureSchema>;

const lines = (max: number) =>
  z.string().max(8000).optional().transform((s) => (s ?? "").split("\n").map((l) => l.trim()).filter(Boolean).slice(0, max));

export const exerciseFormSchema = z.object({
  name_de: z.string().trim().min(2).max(120),
  name_en: z.string().trim().max(120).optional().transform((s) => s || null),
  name_tr: z.string().trim().max(120).optional().transform((s) => s || null),
  primary_muscle: z.enum(MUSCLES),
  secondary_muscles: z.array(z.enum(MUSCLES)).max(8).default([]),
  equipment: z.enum(EQUIPMENTS),
  difficulty: z.coerce.number().int().min(1).max(3),
  measure: z.enum(MEASURES),
  is_unilateral: z.boolean(),
  description: z.string().trim().max(4000).optional().transform((s) => s || null),
  instructions: lines(20),
  common_mistakes: lines(20),
  tags: z.string().max(400).optional().transform((s) => (s ?? "").split(",").map((t) => t.trim().toLowerCase()).filter(Boolean).slice(0, 15)),
  video_url: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((s) => s || null)
    .refine((s) => s === null || /^https:\/\/[^\s]+$/.test(s)),
});

export const assignmentSchema = z.object({
  clientId: z.string().uuid(),
  programId: z.string().uuid(),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")).transform((s) => s || null),
  repeat: z.boolean(),
  individual: z.boolean(),
}).refine((a) => !a.end_date || a.end_date >= a.start_date, { path: ["end_date"] });

/** Sync-Payload des Workout-Trackers (offline erfasst, idempotent per UUID). */
export const workoutSetSyncSchema = z.object({
  id: z.string().uuid(),
  exercise_id: z.string().uuid().nullable(),
  exercise_name: z.string().min(1).max(120),
  planned_exercise_id: z.string().uuid().nullable(),
  exercise_order: z.number().int().min(0).max(200),
  set_index: z.number().int().min(0).max(100),
  set_type: z.enum(SET_TYPES),
  weight_kg: z.number().min(0).max(1999).nullable(),
  reps: z.number().int().min(0).max(500).nullable(),
  rpe: z.number().min(1).max(10).nullable(),
  rir: z.number().int().min(0).max(10).nullable(),
  duration_seconds: z.number().int().min(0).max(86400).nullable(),
  distance_m: z.number().int().min(0).max(1000000).nullable(),
  completed: z.boolean(),
  completed_at: z.string().datetime({ offset: true }).nullable(),
  notes: z.string().max(500).nullable(),
});

export const workoutSyncSchema = z.object({
  session: z.object({
    id: z.string().uuid(),
    assignment_id: z.string().uuid().nullable(),
    workout_day_id: z.string().uuid().nullable(),
    title: z.string().min(1).max(120),
    status: z.enum(["in_progress", "paused", "completed", "abandoned"]),
    started_at: z.string().datetime({ offset: true }),
    finished_at: z.string().datetime({ offset: true }).nullable(),
    paused_seconds: z.number().int().min(0).max(86400),
    perceived_exertion: z.number().int().min(1).max(10).nullable(),
    notes: z.string().max(4000).nullable(),
    circuit_results: z.array(circuitResultSchema).max(8).default([]),
  }),
  sets: z.array(workoutSetSyncSchema).max(400),
  deletedSetIds: z.array(z.string().uuid()).max(400),
});
export type WorkoutSync = z.infer<typeof workoutSyncSchema>;
export type WorkoutSetSync = z.infer<typeof workoutSetSyncSchema>;
