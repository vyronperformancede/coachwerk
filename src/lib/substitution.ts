/** Coach-Vertretung: reine Hilfsfunktionen (getestet in tests/unit/substitution.test.ts). */

export type SubstitutionStatus = "planned" | "active" | "ended" | "cancelled";

/** Status einer Vertretung zum Zeitpunkt `now` (ms). Ende ist exklusiv. */
export function substitutionStatus(s: { starts_at: string; ends_at: string; cancelled_at: string | null }, now: number): SubstitutionStatus {
  if (s.cancelled_at) return "cancelled";
  if (now < new Date(s.starts_at).getTime()) return "planned";
  if (now < new Date(s.ends_at).getTime()) return "active";
  return "ended";
}
