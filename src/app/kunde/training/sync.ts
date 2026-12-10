"use client";

import { deleteLocalSession, getLocalSession, pendingSessions, putLocalSession } from "@/lib/offline/workout-store";
import { toSyncPayload, type TrackerState } from "@/lib/workout/tracker-model";
import { syncWorkoutAction } from "./actions";

/** Überträgt einen lokalen Stand; bei Erfolg wird syncedAt gesetzt (abgeschlossene Sessions werden lokal entfernt). */
export async function syncSession(state: TrackerState): Promise<boolean> {
  if (typeof navigator !== "undefined" && !navigator.onLine) return false;
  try {
    const res = await syncWorkoutAction(toSyncPayload(state));
    if (!res.ok) return false;
    // Nur den übertragenen Stand als synchronisiert markieren – neuere lokale Änderungen bleiben ausstehend
    const local = await getLocalSession(state.id);
    if (!local || local.updatedAt <= state.updatedAt) {
      if (state.status === "completed" || state.status === "abandoned") await deleteLocalSession(state.id);
      else await putLocalSession({ ...state, syncedAt: state.updatedAt, deletedSetIds: [] });
    }
    return true;
  } catch {
    return false;
  }
}

export async function syncAllPending(): Promise<number> {
  const pending = await pendingSessions();
  let left = 0;
  for (const s of pending) if (!(await syncSession(s))) left += 1;
  return left;
}
