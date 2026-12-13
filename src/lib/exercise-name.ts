/**
 * Übungsnamen in der Sprache der Oberfläche. Die Bibliothek pflegt name_de und name_en; für Türkisch
 * gilt Englisch (international gebräuchliche Übungsnamen, siehe contentLocale). Eigene Übungen ohne
 * englischen Namen bleiben deutsch bzw. so, wie der Coach sie benannt hat.
 */
export type ExerciseNames = { name_de: string; name_en?: string | null };

export function exerciseName(ex: ExerciseNames | null | undefined, locale: string, fallback = "–"): string {
  if (!ex) return fallback;
  return (locale !== "de" && ex.name_en) || ex.name_de;
}

/**
 * In Sätzen gespeicherte Namen (Schnappschuss beim Training, in der Sprache der trainierenden Person)
 * übersetzen – nur, wenn der Schnappschuss einem Namen der Übung entspricht (eigene Bezeichnungen bleiben).
 */
export function snapshotExerciseName(snapshot: string, ex: ExerciseNames | null | undefined, locale: string): string {
  if (!ex || (snapshot !== ex.name_de && snapshot !== ex.name_en)) return snapshot;
  return exerciseName(ex, locale);
}
