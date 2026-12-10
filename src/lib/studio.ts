/** Studio/QR-Check-in: Format des QR-Inhalts (nur ein zufälliges Einmal-Token, keine personenbezogenen Daten). */
export const CHECKIN_PREFIX = "VYRON-CI:";
const TOKEN_RE = /^[A-Za-z0-9_-]{32}$/;

export function checkinPayload(token: string) {
  return `${CHECKIN_PREFIX}${token}`;
}

/** QR-Inhalt bzw. Eingabe eines Handscanners prüfen und das Token extrahieren. */
export function parseCheckinPayload(raw: string): string | null {
  const s = raw.trim();
  const token = s.startsWith(CHECKIN_PREFIX) ? s.slice(CHECKIN_PREFIX.length) : s;
  return TOKEN_RE.test(token) ? token : null;
}

export const CHECKIN_TTL_SECONDS = 120;
export const MAX_REPEAT_WEEKS = 26;
