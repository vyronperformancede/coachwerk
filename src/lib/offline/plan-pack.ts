import type { KnownRecords, TrackerState } from "@/lib/workout/tracker-model";

/** Letzte Leistung je Übung (gleiches Format wie im Tracker). */
export type PackPrevious = Record<string, { session: string; sets: { set_index: number; weight_kg: number | null; reps: number | null; duration_seconds: number | null; distance_m: number | null }[] }>;

/** Ein vorbereiteter Plantag für das Training ohne Netz. */
export interface OfflineDay {
  dayId: string;
  dayIndex: number;
  title: string;
  template: Omit<TrackerState, "id" | "started_at" | "updatedAt">;
}

/** Trainingswoche fürs Handy: nur eigene Plandaten, letzte Leistungen und Rekorde – keine Gesundheitswerte. */
export interface OfflinePack {
  version: 1;
  savedAt: string;
  clientId: string;
  program: string | null;
  weekLabel: string | null;
  days: OfflineDay[];
  previous: PackPrevious;
  records: KnownRecords;
}

export const OFFLINE_PACK_MAX_DAYS = 7;
