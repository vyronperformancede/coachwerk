/**
 * Zirkel-Vorlagen (klassischer Zirkel, AMRAP, EMOM) – eigenständig verfasst.
 * Werden in der Vorlagen-Bibliothek der Coaches angeboten und Kunden/Selbst-Trackern als
 * „Zirkel-Vorlagen“ zum Sofortstarten (freies Training mit geführtem Ablauf).
 */
import type { CircuitConfig } from "@/lib/workout/circuit";
import type { L10n, TemplateDay, TemplateExercise, TrainingTemplate } from "./types";

const t = (de: string, en: string, tr: string): L10n => ({ de, en, tr });

/** Zirkel-Übung nach Wiederholungen. */
const r = (slug: string, reps: number, extra: Partial<TemplateExercise> = {}): TemplateExercise =>
  ({ slug, sets: 3, reps: [reps, reps], group: "A", ...extra });
/** Zirkel-Übung nach Zeit (läuft automatisch ab). */
const s = (slug: string, seconds: number, extra: Partial<TemplateExercise> = {}): TemplateExercise =>
  ({ slug, sets: 3, seconds, group: "A", ...extra });

const circuit = (rounds: number, rest_exercise_s: number, rest_round_s: number): CircuitConfig =>
  ({ key: "A", mode: "circuit", rounds, rest_exercise_s, rest_round_s, time_cap_s: null, interval_s: null });
const amrap = (minutes: number): CircuitConfig =>
  ({ key: "A", mode: "amrap", rounds: 1, rest_exercise_s: 0, rest_round_s: 0, time_cap_s: minutes * 60, interval_s: null });
const emom = (rounds: number, interval_s = 60): CircuitConfig =>
  ({ key: "A", mode: "emom", rounds, rest_exercise_s: 0, rest_round_s: 0, time_cap_s: null, interval_s });

const PER_SIDE = t("Pro Seite", "Per side", "Her taraf için");
const sets = (n: number, list: TemplateExercise[]) => list.map((e) => ({ ...e, sets: n }));

// ---------------------------------------------------------------------------
// 1. Ganzkörper-Zirkel zu Hause (Zeit-Intervalle, ohne Geräte)
// ---------------------------------------------------------------------------
const homeA: TemplateDay = {
  day: 0, name: t("Zirkel 40/20 – Ganzkörper", "Circuit 40/20 – full body", "Devre 40/20 – tüm vücut"),
  notes: t("40 Sekunden Belastung, 20 Sekunden Pause, nach jeder Runde 90 Sekunden durchatmen.", "40 seconds work, 20 seconds rest, 90 seconds to recover after each round.", "40 saniye çalışma, 20 saniye dinlenme, her turdan sonra 90 saniye toparlan."),
  circuits: [circuit(3, 20, 90)],
  exercises: [s("jumping-jack", 40), s("bodyweight-squat", 40), s("push-up", 40, { note: t("Bei Bedarf auf den Knien", "On your knees if needed", "Gerekirse dizler yerde") }), s("glute-bridge", 40), s("mountain-climber", 40), s("plank", 40)],
};
const homeB: TemplateDay = {
  day: 2, name: t("Zirkel 40/20 – Beine und Rumpf", "Circuit 40/20 – legs and core", "Devre 40/20 – bacak ve gövde"),
  notes: homeA.notes,
  circuits: [circuit(3, 20, 90)],
  exercises: [s("high-knees", 40), s("reverse-lunge", 40, { note: t("Seiten abwechseln", "Alternate sides", "Tarafları değiştir") }), s("incline-push-up", 40), s("superman", 40), s("bicycle-crunch", 40), s("wall-sit", 40)],
};
const homeCircuit: TrainingTemplate = {
  kind: "training",
  slug: "zirkel-ganzkoerper-zuhause",
  level: "beginner", goal: "fatloss", location: "home", daysPerWeek: 3, minutes: 25,
  name: t("Ganzkörper-Zirkel zu Hause", "Full-body circuit at home", "Evde tüm vücut devresi"),
  summary: t("Zeit-Zirkel ohne Geräte: 40 Sekunden Belastung, 20 Sekunden Pause, 3 Runden.", "Timed circuit without equipment: 40 seconds work, 20 seconds rest, 3 rounds.", "Ekipmansız süreli devre: 40 saniye çalışma, 20 saniye dinlenme, 3 tur."),
  description: t(
    "Zwei Zirkel im Wechsel, die komplett nach Zeit laufen: Die App gibt Belastung und Pause vor, du musst nichts tippen. Ideal für den Einstieg und für Tage mit wenig Zeit. Tempo so wählen, dass die Technik sauber bleibt.",
    "Two alternating circuits that run entirely on time: the app sets work and rest, you don't need to tap anything. Ideal for getting started and for busy days. Pick a pace that keeps your technique clean.",
    "Tamamen süreye göre ilerleyen iki dönüşümlü devre: Çalışma ve dinlenmeyi uygulama belirler, hiçbir şeye dokunman gerekmez. Başlangıç ve yoğun günler için ideal. Tekniği temiz tutacak bir tempo seç.",
  ),
  goalText: t("Kondition und Fettabbau", "Conditioning and fat loss", "Kondisyon ve yağ yakımı"),
  weeks: [{ days: [homeA, homeB, { ...homeA, day: 4 }] }],
};

// ---------------------------------------------------------------------------
// 2. AMRAP mit Kettlebell
// ---------------------------------------------------------------------------
const amrapA: TemplateDay = {
  day: 0, name: t("AMRAP 15 – Kettlebell", "AMRAP 15 – kettlebell", "AMRAP 15 – kettlebell"),
  notes: t("So viele Runden wie möglich in 15 Minuten. Pausen machst du nach Gefühl, die Uhr läuft weiter.", "As many rounds as possible in 15 minutes. Rest when you need to, the clock keeps running.", "15 dakikada yapabildiğin kadar tur. İhtiyaç duydukça dinlen, saat işlemeye devam eder."),
  circuits: [amrap(15)],
  exercises: sets(1, [r("kettlebell-swing", 15), r("goblet-squat", 10), r("push-up", 10), r("sit-up", 15)]),
};
const amrapB: TemplateDay = {
  day: 3, name: t("AMRAP 12 – Ganzkörper", "AMRAP 12 – full body", "AMRAP 12 – tüm vücut"),
  notes: t("So viele Runden wie möglich in 12 Minuten. Notiere dein Ergebnis und versuche es nächstes Mal zu schlagen.", "As many rounds as possible in 12 minutes. Note your score and try to beat it next time.", "12 dakikada yapabildiğin kadar tur. Sonucunu not et ve bir dahaki sefere geçmeye çalış."),
  circuits: [amrap(12)],
  exercises: sets(1, [r("kettlebell-clean", 8, { note: PER_SIDE }), r("reverse-lunge", 10, { note: PER_SIDE }), r("plank-shoulder-tap", 16), r("jump-squat", 10)]),
};
const amrapTemplate: TrainingTemplate = {
  kind: "training",
  slug: "zirkel-amrap-kettlebell",
  level: "intermediate", goal: "fatloss", location: "home", daysPerWeek: 2, minutes: 25,
  name: t("AMRAP mit Kettlebell", "AMRAP with kettlebell", "Kettlebell ile AMRAP"),
  summary: t("Zwei AMRAP-Einheiten (15 und 12 Minuten) mit einer Kettlebell.", "Two AMRAP sessions (15 and 12 minutes) with one kettlebell.", "Tek kettlebell ile iki AMRAP antrenmanı (15 ve 12 dakika)."),
  description: t(
    "AMRAP heißt „As Many Rounds As Possible“: In der vorgegebenen Zeit schaffst du so viele Runden wie möglich. Die App zählt Runden und Übungen mit, dein Ergebnis siehst du im Verlauf – dein Coach auch. Gewicht so wählen, dass alle Wiederholungen ohne Pause klappen.",
    "AMRAP means “As Many Rounds As Possible”: you complete as many rounds as you can in the given time. The app counts rounds and exercises, you see your score in your history – and so does your coach. Choose a weight that lets you do every rep without stopping.",
    "AMRAP, “As Many Rounds As Possible” demektir: Verilen sürede yapabildiğin kadar tur tamamlarsın. Uygulama turları ve egzersizleri sayar, sonucunu geçmişte sen de koçun da görür. Tüm tekrarları durmadan yapabileceğin bir ağırlık seç.",
  ),
  goalText: t("Kraftausdauer und Kondition", "Strength endurance and conditioning", "Kuvvet dayanıklılığı ve kondisyon"),
  weeks: [{ days: [amrapA, amrapB] }],
};

// ---------------------------------------------------------------------------
// 3. EMOM – Athletik
// ---------------------------------------------------------------------------
const emomA: TemplateDay = {
  day: 1, name: t("EMOM 20 – Athletik", "EMOM 20 – athletic", "EMOM 20 – atletik"),
  notes: t("Zu jeder vollen Minute startet die nächste Übung. Bist du früher fertig, ist die Restzeit Pause.", "Every full minute the next exercise starts. Finish early and the rest of the minute is rest.", "Her tam dakikada sıradaki egzersiz başlar. Erken bitirirsen dakikanın kalanı dinlenmedir."),
  circuits: [emom(5)],
  exercises: sets(5, [r("kettlebell-swing", 12), r("burpee", 8), r("goblet-squat", 10), s("mountain-climber", 30)]),
};
const emomB: TemplateDay = {
  day: 4, name: t("EMOM 16 – Kraft und Sprung", "EMOM 16 – strength and jumps", "EMOM 16 – kuvvet ve sıçrama"),
  notes: emomA.notes,
  circuits: [emom(4)],
  exercises: sets(4, [r("dumbbell-thruster", 10), r("inverted-row", 8), r("box-jump", 8), r("hanging-knee-raise", 10)]),
};
const emomTemplate: TrainingTemplate = {
  kind: "training",
  slug: "zirkel-emom-athletik",
  level: "intermediate", goal: "fatloss", location: "gym", daysPerWeek: 2, minutes: 30,
  name: t("EMOM – Athletik", "EMOM – athletic", "EMOM – atletik"),
  summary: t("Zwei EMOM-Einheiten: jede Minute eine Übung, die Restzeit ist Pause.", "Two EMOM sessions: one exercise every minute, the time left is rest.", "İki EMOM antrenmanı: her dakika bir egzersiz, kalan süre dinlenme."),
  description: t(
    "EMOM heißt „Every Minute On the Minute“: Zu jeder vollen Minute startet die nächste Übung, die Übungen wechseln sich ab. Wer schneller fertig ist, hat mehr Pause. Wird es zu knapp, die Wiederholungen etwas senken.",
    "EMOM means “Every Minute On the Minute”: the next exercise starts every full minute and the exercises take turns. Finish faster and you get more rest. If it gets too tight, lower the reps a little.",
    "EMOM, “Every Minute On the Minute” demektir: Her tam dakikada sıradaki egzersiz başlar ve egzersizler sırayla değişir. Daha hızlı bitiren daha çok dinlenir. Zorlanırsan tekrarları biraz azalt.",
  ),
  goalText: t("Athletik und Kondition", "Athleticism and conditioning", "Atletizm ve kondisyon"),
  weeks: [{ days: [emomA, emomB] }],
};

// ---------------------------------------------------------------------------
// 4. Studio-Zirkel an Maschinen
// ---------------------------------------------------------------------------
const gymA: TemplateDay = {
  day: 0, name: t("Maschinen-Zirkel A", "Machine circuit A", "Makine devresi A"),
  notes: t("Jede Übung 12 Wiederholungen, 30 Sekunden zum Gerätewechsel, nach jeder Runde 2 Minuten Pause.", "12 reps per exercise, 30 seconds to switch machines, 2 minutes rest after each round.", "Her egzersiz 12 tekrar, alet değişimi için 30 saniye, her turdan sonra 2 dakika dinlenme."),
  circuits: [circuit(3, 30, 120)],
  exercises: [r("leg-press", 12), r("machine-chest-press", 12), r("lat-pulldown", 12), r("leg-curl-seated", 12), r("machine-shoulder-press", 12), r("cable-crunch", 15)],
};
const gymB: TemplateDay = {
  day: 2, name: t("Maschinen-Zirkel B", "Machine circuit B", "Makine devresi B"),
  notes: gymA.notes,
  circuits: [circuit(3, 30, 120)],
  exercises: [r("leg-extension", 12), r("machine-row", 12), r("pec-deck", 12), r("hip-abduction-machine", 15), r("triceps-pushdown", 12), r("cable-curl", 12)],
};
const gymCircuit: TrainingTemplate = {
  kind: "training",
  slug: "zirkel-studio-maschinen",
  level: "beginner", goal: "health", location: "gym", daysPerWeek: 3, minutes: 40,
  name: t("Studio-Zirkel an Maschinen", "Gym machine circuit", "Spor salonunda makine devresi"),
  summary: t("Klassischer Zirkel an Geräten: 6 Stationen, 3 Runden, ideal für Einsteiger.", "Classic machine circuit: 6 stations, 3 rounds, ideal for beginners.", "Klasik makine devresi: 6 istasyon, 3 tur; yeni başlayanlar için ideal."),
  description: t(
    "Zwei Zirkel mit je sechs Geräten, die im Wechsel trainiert werden. Nach jeder Station tippst du auf „Erledigt“, die App startet die Wechselpause und zeigt die nächste Station. Gewicht steigern, sobald alle Runden mit 12 sauberen Wiederholungen klappen.",
    "Two circuits with six machines each, trained alternately. After each station you tap “Done”, the app starts the switch rest and shows the next station. Add weight once all rounds work with 12 clean reps.",
    "Her biri altı aletten oluşan iki devre dönüşümlü çalışılır. Her istasyondan sonra „Tamam“a dokunursun, uygulama geçiş molasını başlatır ve sıradaki istasyonu gösterir. Tüm turlar 12 temiz tekrarla yapılınca ağırlığı artır.",
  ),
  goalText: t("Fitness und Muskelaufbau", "Fitness and muscle gain", "Fitness ve kas gelişimi"),
  weeks: [{ days: [gymA, gymB, { ...gymA, day: 4 }] }],
};

export const circuitTemplates: TrainingTemplate[] = [homeCircuit, amrapTemplate, emomTemplate, gymCircuit];

export interface CircuitPreset { id: string; template: TrainingTemplate; day: TemplateDay }

/** Sofortstart-Zirkel für Kunden und Selbst-Tracker (je Vorlage die unterschiedlichen Tage). */
export const circuitPresets: CircuitPreset[] = circuitTemplates.flatMap((tpl) => {
  const seen = new Set<string>();
  return tpl.weeks[0].days.flatMap((day, i) => {
    if (seen.has(day.name.de)) return [];
    seen.add(day.name.de);
    return [{ id: `${tpl.slug}~${i + 1}`, template: tpl, day }];
  });
});

export function circuitPreset(id: string): CircuitPreset | null {
  return circuitPresets.find((p) => p.id === id) ?? null;
}
