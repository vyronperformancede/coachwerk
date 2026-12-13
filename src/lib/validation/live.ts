import { z } from "zod";
import { workoutSyncSchema } from "./training";

/** Sync-Format des Live-Modus: Einheit + je Athlet ein normales Workout-Sync-Paket. */
export const liveSyncSchema = z.object({
  live: z.object({
    id: z.string().uuid(),
    title: z.string().trim().min(1).max(120),
    status: z.enum(["in_progress", "completed", "abandoned"]),
    started_at: z.string().datetime({ offset: true }),
    finished_at: z.string().datetime({ offset: true }).nullable(),
    notes: z.string().max(4000).nullable(),
    group_id: z.string().uuid().nullable(),
  }),
  athletes: z.array(z.object({ client_id: z.string().uuid(), sync: workoutSyncSchema })).min(1).max(10),
});
export type LiveSync = z.infer<typeof liveSyncSchema>;
