// Trainings-Demotexte (Planname, Woche, Tage, Einheiten) in der Sprache der Aufnahme, damit z. B. türkische
// Videos und Hilfe-Screenshots keine deutschen Plannamen zeigen. Übungsnamen kommen aus der Bibliothek
// (name_de/name_en/name_tr). Genutzt von scripts/videos/record.mjs und scripts/help/shots.mjs.
export const DEMO_TRAINING_TEXTS = [
  { table: "workout_programs", col: "name", t: { de: "Ganzkörper 3× pro Woche", en: "Full body 3× per week", tr: "Haftada 3× tüm vücut" } },
  { table: "workout_programs", col: "description", t: { de: "Demo-Plan mit Grundübungen.", en: "Demo plan with compound lifts.", tr: "Temel egzersizlerle demo plan." } },
  { table: "workout_programs", col: "goal", t: { de: "Kraft", en: "Strength", tr: "Güç" } },
  { table: "workout_weeks", col: "label", t: { de: "Grundwoche", en: "Base week", tr: "Temel hafta" } },
  ...["A", "B", "C"].map((x) => ({ table: "workout_days", col: "name", t: { de: `Tag ${x}`, en: `Day ${x}`, tr: `${x} Günü` } })),
  ...["A", "B", "C"].map((x) => ({ table: "workout_sessions", col: "title", t: { de: `Tag ${x}`, en: `Day ${x}`, tr: `${x} Günü` } })),
  { table: "workout_sessions", col: "title", t: { de: "Ziehen & Drücken", en: "Pull & Push", tr: "Çekiş & İtiş" } },
  { table: "workout_sessions", col: "title", t: { de: "Oberkörper & Beine", en: "Upper body & legs", tr: "Üst vücut & bacak" } },
];

/** Setzt die Demotexte der Demo-Organisation (und der Selbst-Trackerin) auf die gewünschte Sprache. */
export async function localizeDemoTraining(admin, { demoOrg, selfEmail }, locale) {
  const selfOrg = (await admin.from("clients").select("organization_id").eq("email", selfEmail).maybeSingle()).data?.organization_id;
  for (const { table, col, t } of DEMO_TRAINING_TEXTS) {
    const { error } = await admin.from(table).update({ [col]: t[locale] ?? t.de }).in(col, Object.values(t))
      .in("organization_id", [demoOrg, ...(selfOrg ? [selfOrg] : [])]);
    if (error) console.warn(`Demotext ${table}.${col}: ${error.message}`);
  }
}
