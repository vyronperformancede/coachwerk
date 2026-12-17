"use client";

import type { TrackerState } from "@/lib/workout/tracker-model";

/**
 * Lokaler Speicher für laufende Trainings (IndexedDB). Enthält ausschließlich die eigenen
 * Trainingsdaten des angemeldeten Kunden auf dessen Gerät. Beim Abmelden wird die Datenbank
 * per Clear-Site-Data ("storage") gelöscht.
 */
const DB_NAME = "cw-workouts";
const STORE = "sessions";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => { db.close(); resolve(req.result); };
    t.onerror = () => { db.close(); reject(t.error); };
  });
}

const available = () => typeof indexedDB !== "undefined";

export async function getLocalSession(id: string): Promise<TrackerState | undefined> {
  if (!available()) return undefined;
  try { return await tx<TrackerState | undefined>("readonly", (s) => s.get(id)); } catch { return undefined; }
}

export async function putLocalSession(state: TrackerState): Promise<void> {
  if (!available()) return;
  try { await tx("readwrite", (s) => s.put(state)); } catch { /* Speicher voll/privat: Sync läuft trotzdem online */ }
}

export async function deleteLocalSession(id: string): Promise<void> {
  if (!available()) return;
  try { await tx("readwrite", (s) => s.delete(id)); } catch { /* ignorieren */ }
}

/** Alle lokal gespeicherten Sessions mit nicht synchronisierten Änderungen. */
export async function pendingSessions(): Promise<TrackerState[]> {
  if (!available()) return [];
  try {
    const all = await tx<TrackerState[]>("readonly", (s) => s.getAll());
    // Noch nicht gestartetes freies Training bleibt bis zum Start nur auf dem Gerät
    return all.filter((x) => !x.not_started && (x.syncedAt === null || x.updatedAt > x.syncedAt));
  } catch { return []; }
}

/** Neueste lokal laufende (nicht abgeschlossene) Session der letzten 12 Stunden – Fallback für „Training fortsetzen“. */
export async function latestOpenLocalSession(): Promise<TrackerState | undefined> {
  if (!available()) return undefined;
  try {
    const all = await tx<TrackerState[]>("readonly", (s) => s.getAll());
    const cutoff = Date.now() - 12 * 3600_000;
    return all
      .filter((x) => (x.status === "in_progress" || x.status === "paused") && Date.parse(x.started_at) >= cutoff)
      .sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at))[0];
  } catch { return undefined; }
}

/** Leere, nie gestartete freie Trainings entfernen (z. B. nur geöffnet und wieder verlassen). */
export async function deleteEmptyUnstartedSessions(): Promise<void> {
  if (!available()) return;
  try {
    const all = await tx<TrackerState[]>("readonly", (s) => s.getAll());
    for (const x of all) if (x.not_started && x.exercises.length === 0) await deleteLocalSession(x.id);
  } catch { /* ignorieren */ }
}
