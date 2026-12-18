/** App-Sperre (nur dieses Gerät): Einstellungen in localStorage, Zeitpunkt der letzten Nutzung, Entscheidung „sperren?“. */
export const LOCK_KEY = "cw-lock";
export const LOCK_SEEN_KEY = "cw-lock-seen";
/** Gesetzt, solange die App gesperrt ist: Neu laden hebt die Sperre nicht auf. */
export const LOCK_ACTIVE_KEY = "cw-lock-active";
export const LOCK_AFTER = [0, 1, 5, 15] as const;
export type LockAfter = (typeof LOCK_AFTER)[number];
export interface LockSettings { on: boolean; after: LockAfter; user: string }

export function parseLock(raw: string | null, userId: string): LockSettings | null {
  try {
    const s = JSON.parse(raw ?? "null") as Partial<LockSettings> | null;
    if (!s?.on || s.user !== userId || !LOCK_AFTER.includes(s.after as LockAfter)) return null;
    return { on: true, after: s.after as LockAfter, user: userId };
  } catch { return null; }
}

/** Sperren, wenn die App seit `after` Minuten nicht benutzt wurde (oder es keinen Zeitpunkt gibt, z. B. nach einem Neustart). */
export function shouldLock(settings: LockSettings | null, lastSeen: number | null, now: number, active = false): boolean {
  if (!settings) return false;
  if (active) return true;
  if (lastSeen == null || !Number.isFinite(lastSeen)) return true;
  return now - lastSeen >= settings.after * 60_000;
}
