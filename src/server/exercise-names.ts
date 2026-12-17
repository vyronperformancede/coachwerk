import "server-only";
import { createClient } from "@/lib/supabase/server";
import { snapshotExerciseName } from "@/lib/exercise-name";

/**
 * Gespeicherte Übungsnamen (Schnappschüsse aus Sätzen, z. B. in Berichten und im Jahresrückblick) in die Sprache
 * der Oberfläche übersetzen. Nur Namen der globalen Bibliothek werden übersetzt; eigene Bezeichnungen bleiben.
 */
export async function translateSnapshotNames(names: string[], locale: string): Promise<(name: string) => string> {
  const list = [...new Set(names.filter(Boolean))].slice(0, 200);
  if (list.length === 0) return (n) => n;
  const supabase = await createClient();
  const quoted = list.map((n) => `"${n.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`).join(",");
  const { data } = await supabase.from("exercises").select("name_de, name_en, name_tr").is("organization_id", null)
    .or(`name_de.in.(${quoted}),name_en.in.(${quoted}),name_tr.in.(${quoted})`);
  const byName = new Map<string, { name_de: string; name_en: string | null; name_tr: string | null }>();
  for (const ex of data ?? []) for (const n of [ex.name_de, ex.name_en, ex.name_tr]) if (n && !byName.has(n)) byName.set(n, ex);
  return (n) => snapshotExerciseName(n, byName.get(n), locale);
}
