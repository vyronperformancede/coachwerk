/**
 * Übungsnamen in der Sprache der Oberfläche. Die Bibliothek pflegt name_de, name_en und name_tr
 * (türkische Namen wie auf den Muskelbildern, gängige Studiobegriffe bleiben englisch). Fehlt der
 * türkische Name, gilt Englisch. Eigene Übungen ohne Übersetzung bleiben so, wie der Coach sie benannt hat.
 */
export type ExerciseNames = { name_de: string; name_en?: string | null; name_tr?: string | null };

export function exerciseName(ex: ExerciseNames | null | undefined, locale: string, fallback = "–"): string {
  if (!ex) return fallback;
  if (locale === "tr" && ex.name_tr) return ex.name_tr;
  return (locale !== "de" && ex.name_en) || ex.name_de;
}

/** Zweitname unter dem Übungsnamen (z. B. Englisch unter Deutsch/Türkisch), sonst null. */
export function exerciseSecondaryName(ex: ExerciseNames, locale: string): string | null {
  const main = exerciseName(ex, locale);
  const second = locale === "en" ? ex.name_de : ex.name_en || (locale !== "de" ? ex.name_de : null);
  return second && second !== main ? second : null;
}

/**
 * In Sätzen gespeicherte Namen (Schnappschuss beim Training, in der Sprache der trainierenden Person)
 * übersetzen – nur, wenn der Schnappschuss einem Namen der Übung entspricht (eigene Bezeichnungen bleiben).
 */
export function snapshotExerciseName(snapshot: string, ex: ExerciseNames | null | undefined, locale: string): string {
  if (!ex || (snapshot !== ex.name_de && snapshot !== ex.name_en && snapshot !== ex.name_tr)) return snapshot;
  return exerciseName(ex, locale);
}
