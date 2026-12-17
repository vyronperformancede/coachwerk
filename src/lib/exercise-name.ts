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

/** Beschreibungs- und Ausführungstexte; die Bibliothek pflegt sie auf Deutsch, Englisch und Türkisch. */
export type ExerciseTextsSource = {
  description: string | null;
  instructions: string[];
  common_mistakes: string[];
  description_en?: string | null;
  description_tr?: string | null;
  instructions_en?: string[] | null;
  instructions_tr?: string[] | null;
  common_mistakes_en?: string[] | null;
  common_mistakes_tr?: string[] | null;
};

/**
 * Texte in der Sprache der Oberfläche: Türkisch → Englisch → Deutsch, Englisch → Deutsch. Jedes Feld fällt
 * einzeln zurück; eigene Übungen (nur Grundfelder) bleiben so, wie der Coach sie geschrieben hat.
 */
export function exerciseTexts(ex: ExerciseTextsSource, locale: string): { description: string | null; instructions: string[]; mistakes: string[] } {
  const order = locale === "tr" ? (["tr", "en"] as const) : locale === "en" ? (["en"] as const) : ([] as const);
  const pickText = (base: string | null, byLocale: Record<"en" | "tr", string | null | undefined>) => {
    for (const l of order) if (byLocale[l]?.trim()) return byLocale[l]!;
    return base;
  };
  const pickList = (base: string[], byLocale: Record<"en" | "tr", string[] | null | undefined>) => {
    for (const l of order) if (byLocale[l]?.length) return byLocale[l]!;
    return base;
  };
  return {
    description: pickText(ex.description, { en: ex.description_en, tr: ex.description_tr }),
    instructions: pickList(ex.instructions, { en: ex.instructions_en, tr: ex.instructions_tr }),
    mistakes: pickList(ex.common_mistakes, { en: ex.common_mistakes_en, tr: ex.common_mistakes_tr }),
  };
}
