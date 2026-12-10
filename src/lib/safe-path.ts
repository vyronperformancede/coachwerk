/**
 * Prüft, ob ein Weiterleitungsziel ein relativer Pfad dieser Anwendung ist (Open-Redirect-Schutz).
 * Abgelehnt: absolute/protokollrelative URLs, Backslashes, Steuerzeichen (Browser entfernen Tab/Zeilenumbruch,
 * wodurch aus „/\t/evil“ „//evil“ würde) und überlange Werte.
 */
export function isSafeInternalPath(next: unknown): next is string {
  if (typeof next !== "string" || next.length === 0 || next.length > 500) return false;
  if (!next.startsWith("/") || next.startsWith("//")) return false;
  if (/[\\\u0000-\u001f\u007f]/.test(next)) return false;
  try {
    const u = new URL(next, "https://coachwerk.invalid");
    return u.origin === "https://coachwerk.invalid";
  } catch {
    return false;
  }
}
