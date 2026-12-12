/** Gemeinsame Konstanten für Steckbrief und „Coach finden“ (Server und Browser). */
export const LISTING_VIDEO_BUCKET = "listing-media";
export const LISTING_VIDEO_MAX_BYTES = 50 * 1024 * 1024;
export const LISTING_VIDEO_MAX_SECONDS = 60;
export const LISTING_VIDEO_TYPES: Record<string, "mp4" | "webm" | "mov"> = { "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" };
export const LISTING_VIDEO_PATH = /^[0-9a-f-]{36}\/video-[0-9a-f-]{36}\.(mp4|webm|mov)$/;

/** Hat ein Termin begonnen? (Serverzeit; außerhalb des Renderns, damit Seiten rein bleiben) */
export function hasStarted(iso: string | null | undefined, now: number = Date.now()): boolean {
  return iso ? new Date(iso).getTime() <= now : false;
}

/** Standard-Beginn für einen Terminvorschlag: morgen zur vollen Stunde. */
export function defaultProposalStart(now: number = Date.now()): Date {
  const d = new Date(now + 24 * 3600_000);
  d.setUTCMinutes(0, 0, 0);
  return d;
}

/** Anzeigename einer Bewertung wie in der Datenbank (submit_coach_review): „Vorname N.“, sonst null. */
export function reviewDisplayName(fullName: string | null | undefined): string | null {
  const parts = (fullName ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return null;
  const initial = parts.length > 1 ? ` ${parts[1][0]}.` : "";
  return `${parts[0]}${initial}`.slice(0, 60);
}
