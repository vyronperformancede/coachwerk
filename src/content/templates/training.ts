/**
 * Fertige Trainingspläne der Vorlagen-Bibliothek (eigenständig verfasst, keine Nachbildung bekannter Programme).
 * Grundidee aller Pläne: Doppelprogression – erst Wiederholungen bis zur oberen Grenze steigern, dann Gewicht erhöhen.
 */
import type { L10n, TemplateDay, TemplateExercise, TemplateWeek, TrainingTemplate } from "./types";
import { circuitTemplates } from "./circuits";

const t = (de: string, en: string, tr: string): L10n => ({ de, en, tr });

/** Übung mit Wiederholungsbereich. */
const r = (slug: string, sets: number, min: number, max: number, rest: number, extra: Partial<TemplateExercise> = {}): TemplateExercise =>
  ({ slug, sets, reps: [min, max], rest, ...extra });
/** Übung mit Zeitvorgabe je Satz. */
const s = (slug: string, sets: number, seconds: number, rest: number, extra: Partial<TemplateExercise> = {}): TemplateExercise =>
  ({ slug, sets, seconds, rest, ...extra });

const PER_SIDE = t("Pro Seite", "Per side", "Her taraf için");
const CIRCUIT_NOTE = t(
  "Zirkel: Übungen nacheinander mit 15 Sekunden Pause, nach jeder Runde 90 Sekunden Pause.",
  "Circuit: do the exercises back to back with 15 seconds rest, rest 90 seconds after each round.",
  "Devre: Egzersizleri 15 saniye arayla art arda yap, her turdan sonra 90 saniye dinlen.",
);

// ---------------------------------------------------------------------------
// 1. Ganzkörper für Einsteiger (Studio)
// ---------------------------------------------------------------------------
const beginnerGym: TrainingTemplate = {
  kind: "training",
  slug: "ganzkoerper-einsteiger-studio",
  level: "beginner", goal: "muscle", location: "gym", daysPerWeek: 3, minutes: 50,
  name: t("Ganzkörper für Einsteiger (Studio)", "Full body for beginners (gym)", "Yeni başlayanlar için tüm vücut (spor salonu)"),
  summary: t(
    "3 Tage pro Woche, Maschinen und Kurzhanteln, ideal für die ersten Monate.",
    "3 days a week with machines and dumbbells, ideal for the first months.",
    "Haftada 3 gün, makine ve dambıl ile; ilk aylar için ideal.",
  ),
  description: t(
    "Drei unterschiedliche Ganzkörper-Einheiten mit einfachen, gut erlernbaren Übungen. Jede Übung 2–3 Wiederholungen vor dem Muskelversagen beenden. Wenn alle Sätze die obere Wiederholungszahl erreichen, beim nächsten Mal das Gewicht leicht erhöhen.",
    "Three different full-body sessions with simple exercises that are easy to learn. Stop every set 2–3 reps before failure. Once all sets reach the top of the rep range, add a little weight next time.",
    "Kolay öğrenilen basit egzersizlerle üç farklı tüm vücut antrenmanı. Her seti tükenmeden 2–3 tekrar önce bitir. Tüm setlerde üst tekrar sayısına ulaşınca bir sonraki antrenmanda ağırlığı biraz artır.",
  ),
  goalText: t("Muskelaufbau und Technik lernen", "Build muscle and learn technique", "Kas geliştirme ve teknik öğrenme"),
  weeks: [{
    days: [
      { day: 0, name: t("Ganzkörper A", "Full body A", "Tüm vücut A"), exercises: [
        r("goblet-squat", 3, 8, 12, 90, { rir: 2 }),
        r("machine-chest-press", 3, 8, 12, 90, { rir: 2 }),
        r("lat-pulldown", 3, 8, 12, 90, { rir: 2 }),
        r("dumbbell-rdl", 3, 10, 12, 90, { rir: 2 }),
        r("seated-dumbbell-press", 2, 10, 12, 75, { rir: 2 }),
        s("plank", 3, 30, 45),
      ] },
      { day: 2, name: t("Ganzkörper B", "Full body B", "Tüm vücut B"), exercises: [
        r("leg-press", 3, 10, 12, 90, { rir: 2 }),
        r("dumbbell-bench-press", 3, 8, 12, 90, { rir: 2 }),
        r("seated-cable-row", 3, 10, 12, 90, { rir: 2 }),
        r("glute-bridge", 3, 12, 15, 60),
        r("face-pull", 2, 12, 15, 60, { rir: 2 }),
        r("dead-bug", 3, 8, 10, 45, { note: PER_SIDE }),
      ] },
      { day: 4, name: t("Ganzkörper C", "Full body C", "Tüm vücut C"), exercises: [
        r("reverse-lunge", 3, 8, 10, 90, { rir: 2, note: PER_SIDE }),
        r("incline-dumbbell-press", 3, 8, 12, 90, { rir: 2 }),
        r("chest-supported-row", 3, 10, 12, 90, { rir: 2 }),
        r("leg-curl-seated", 3, 10, 12, 75, { rir: 2 }),
        r("lateral-raise", 2, 12, 15, 60, { rir: 2 }),
        s("side-plank", 2, 20, 45, { note: PER_SIDE }),
      ] },
    ],
  }],
};

// ---------------------------------------------------------------------------
// 2. Ganzkörper zuhause (Kurzhanteln und Körpergewicht)
// ---------------------------------------------------------------------------
const homeA: TemplateDay["exercises"] = [
  r("goblet-squat", 3, 10, 15, 75, { rir: 2 }),
  r("push-up", 3, 6, 15, 75, { note: t("Zu schwer? Hände erhöht aufstützen.", "Too hard? Put your hands on a raised surface.", "Zor mu? Ellerini yüksek bir yere koy.") }),
  r("dumbbell-row", 3, 10, 12, 60, { rir: 2, note: PER_SIDE }),
  r("dumbbell-rdl", 3, 10, 12, 75, { rir: 2 }),
  s("plank", 3, 40, 45),
];
const homeTemplate: TrainingTemplate = {
  kind: "training",
  slug: "ganzkoerper-zuhause",
  level: "beginner", goal: "fatloss", location: "home", daysPerWeek: 3, minutes: 40,
  name: t("Ganzkörper zuhause", "Full body at home", "Evde tüm vücut"),
  summary: t(
    "3 Tage pro Woche, nur Kurzhanteln und Körpergewicht – ohne Studio.",
    "3 days a week, only dumbbells and bodyweight – no gym needed.",
    "Haftada 3 gün, sadece dambıl ve vücut ağırlığı; spor salonu gerekmez.",
  ),
  description: t(
    "Zwei Einheiten (A und B) im Wechsel: Montag A, Mittwoch B, Freitag A. In der Folgewoche B, A, B. Ein Paar Kurzhanteln und eine Matte reichen. Steigere zuerst die Wiederholungen, dann das Gewicht oder die Schwierigkeit.",
    "Two sessions (A and B) alternating: Monday A, Wednesday B, Friday A. The following week B, A, B. A pair of dumbbells and a mat are enough. Increase reps first, then weight or difficulty.",
    "İki antrenman (A ve B) dönüşümlü: pazartesi A, çarşamba B, cuma A. Sonraki hafta B, A, B. Bir çift dambıl ve bir mat yeterli. Önce tekrarları, sonra ağırlığı veya zorluğu artır.",
  ),
  goalText: t("Fitness, Kraft und Kalorienverbrauch", "Fitness, strength and calorie burn", "Kondisyon, kuvvet ve kalori yakımı"),
  weeks: [{
    days: [
      { day: 0, name: t("Zuhause A", "Home A", "Ev A"), exercises: homeA },
      { day: 2, name: t("Zuhause B", "Home B", "Ev B"), exercises: [
        r("bulgarian-split-squat", 3, 8, 12, 75, { rir: 2, note: PER_SIDE }),
        r("pike-push-up", 3, 6, 10, 75),
        r("rear-delt-fly", 3, 12, 15, 60, { rir: 2 }),
        r("single-leg-glute-bridge", 3, 10, 12, 60, { note: PER_SIDE }),
        r("dead-bug", 3, 10, 10, 45, { note: PER_SIDE }),
        s("mountain-climber", 3, 30, 45),
      ] },
      { day: 4, name: t("Zuhause A", "Home A", "Ev A"), exercises: homeA },
    ],
  }],
};

// ---------------------------------------------------------------------------
// 3. Oberkörper/Unterkörper (4 Tage)
// ---------------------------------------------------------------------------
const upperLower: TrainingTemplate = {
  kind: "training",
  slug: "oberkoerper-unterkoerper-4-tage",
  level: "intermediate", goal: "muscle", location: "gym", daysPerWeek: 4, minutes: 60,
  name: t("Oberkörper/Unterkörper (4 Tage)", "Upper/lower split (4 days)", "Üst/alt vücut bölünmüş program (4 gün)"),
  summary: t(
    "Bewährte Aufteilung für Fortgeschrittene mit Fokus auf Muskelaufbau.",
    "Proven split for intermediates with a focus on building muscle.",
    "Kas gelişimine odaklanan, orta seviye için kanıtlanmış bölünme.",
  ),
  description: t(
    "Jede Muskelgruppe wird zweimal pro Woche trainiert. Grundübungen am Anfang mit längerer Pause, danach Ergänzungsübungen. 1–2 Wiederholungen vor dem Muskelversagen bleiben. Alle 6–8 Wochen eine leichtere Woche einplanen.",
    "Every muscle group is trained twice a week. Compound lifts first with longer rest, accessories afterwards. Keep 1–2 reps in reserve. Plan a lighter week every 6–8 weeks.",
    "Her kas grubu haftada iki kez çalışılır. Önce uzun dinlenmeli temel hareketler, sonra yardımcı egzersizler. Tükenmeye 1–2 tekrar kala bitir. Her 6–8 haftada bir hafif hafta planla.",
  ),
  goalText: t("Muskelaufbau", "Muscle gain", "Kas gelişimi"),
  weeks: [{
    days: [
      { day: 0, name: t("Oberkörper A", "Upper A", "Üst vücut A"), exercises: [
        r("bench-press", 4, 6, 8, 150, { rir: 2, warmup: 2 }),
        r("barbell-row", 4, 6, 10, 120, { rir: 2 }),
        r("seated-dumbbell-press", 3, 8, 12, 90, { rir: 1 }),
        r("lat-pulldown", 3, 10, 12, 90, { rir: 1 }),
        r("ez-bar-curl", 2, 10, 12, 60, { rir: 1 }),
        r("rope-pushdown", 2, 10, 12, 60, { rir: 1 }),
      ] },
      { day: 1, name: t("Unterkörper A", "Lower A", "Alt vücut A"), exercises: [
        r("back-squat", 4, 6, 8, 180, { rir: 2, warmup: 2 }),
        r("romanian-deadlift", 3, 8, 10, 120, { rir: 2 }),
        r("leg-press", 3, 10, 12, 90, { rir: 1 }),
        r("leg-curl-seated", 3, 10, 12, 75, { rir: 1 }),
        r("standing-calf-raise", 3, 10, 15, 60, { rir: 1 }),
        r("hanging-knee-raise", 3, 10, 15, 60),
      ] },
      { day: 3, name: t("Oberkörper B", "Upper B", "Üst vücut B"), exercises: [
        r("incline-dumbbell-press", 4, 8, 10, 120, { rir: 2, warmup: 1 }),
        r("pull-up", 4, 6, 10, 120, { rir: 2, note: t("Alternativ: Klimmzug mit Unterstützung.", "Alternative: assisted pull-up.", "Alternatif: destekli barfiks.") }),
        r("cable-lateral-raise", 3, 12, 15, 60, { rir: 1 }),
        r("seated-cable-row", 3, 10, 12, 90, { rir: 1 }),
        r("hammer-curl", 2, 10, 12, 60, { rir: 1 }),
        r("overhead-cable-extension", 2, 10, 12, 60, { rir: 1 }),
      ] },
      { day: 4, name: t("Unterkörper B", "Lower B", "Alt vücut B"), exercises: [
        r("deadlift", 3, 4, 6, 180, { rir: 2, warmup: 2 }),
        r("bulgarian-split-squat", 3, 8, 10, 90, { rir: 2, note: PER_SIDE }),
        r("hip-thrust", 3, 8, 12, 90, { rir: 1 }),
        r("leg-extension", 3, 12, 15, 60, { rir: 1 }),
        r("seated-calf-raise", 3, 12, 15, 60, { rir: 1 }),
        r("cable-crunch", 3, 10, 15, 60),
      ] },
    ],
  }],
};

// ---------------------------------------------------------------------------
// 4. Push/Pull/Beine (6 Tage)
// ---------------------------------------------------------------------------
const ppl: TrainingTemplate = {
  kind: "training",
  slug: "push-pull-beine-6-tage",
  level: "advanced", goal: "muscle", location: "gym", daysPerWeek: 6, minutes: 65,
  name: t("Push/Pull/Beine (6 Tage)", "Push/pull/legs (6 days)", "İtme/çekme/bacak (6 gün)"),
  summary: t(
    "Hohes Trainingsvolumen für erfahrene Sportler mit guter Regeneration.",
    "High training volume for experienced lifters with good recovery.",
    "İyi toparlanan deneyimli sporcular için yüksek antrenman hacmi.",
  ),
  description: t(
    "Zwei Durchgänge pro Woche mit unterschiedlichen Schwerpunkten (A schwerer, B mehr Wiederholungen). Sonntag ist Ruhetag. Wenn Schlaf oder Leistung leiden, Sätze reduzieren oder eine Einheit streichen.",
    "Two rounds per week with different focus (A heavier, B more reps). Sunday is a rest day. If sleep or performance suffer, reduce sets or drop a session.",
    "Haftada farklı odaklı iki tur (A daha ağır, B daha çok tekrar). Pazar dinlenme günü. Uyku veya performans düşerse set sayısını azalt ya da bir antrenmanı çıkar.",
  ),
  goalText: t("Muskelaufbau mit hohem Volumen", "Muscle gain with high volume", "Yüksek hacimle kas gelişimi"),
  weeks: [{
    days: [
      { day: 0, name: t("Push A", "Push A", "İtme A"), exercises: [
        r("bench-press", 4, 5, 8, 150, { rir: 2, warmup: 2 }),
        r("overhead-press", 3, 6, 10, 120, { rir: 2 }),
        r("incline-dumbbell-press", 3, 8, 12, 90, { rir: 1 }),
        r("lateral-raise", 4, 12, 20, 60, { rir: 1 }),
        r("rope-pushdown", 3, 10, 15, 60, { rir: 1 }),
        r("overhead-triceps-extension", 2, 10, 15, 60, { rir: 1 }),
      ] },
      { day: 1, name: t("Pull A", "Pull A", "Çekme A"), exercises: [
        r("pull-up", 4, 6, 10, 120, { rir: 2 }),
        r("barbell-row", 3, 6, 10, 120, { rir: 2 }),
        r("close-grip-pulldown", 3, 10, 12, 90, { rir: 1 }),
        r("face-pull", 3, 12, 15, 60, { rir: 1 }),
        r("barbell-curl", 3, 8, 12, 60, { rir: 1 }),
        r("hammer-curl", 2, 10, 12, 60, { rir: 1 }),
      ] },
      { day: 2, name: t("Beine A", "Legs A", "Bacak A"), exercises: [
        r("back-squat", 4, 5, 8, 180, { rir: 2, warmup: 2 }),
        r("romanian-deadlift", 3, 8, 10, 120, { rir: 2 }),
        r("leg-press", 3, 10, 15, 90, { rir: 1 }),
        r("leg-curl-lying", 3, 10, 12, 75, { rir: 1 }),
        r("standing-calf-raise", 4, 10, 15, 60, { rir: 1 }),
        r("hanging-leg-raise", 3, 8, 12, 60),
      ] },
      { day: 3, name: t("Push B", "Push B", "İtme B"), exercises: [
        r("incline-bench-press", 4, 6, 10, 150, { rir: 2, warmup: 1 }),
        r("seated-dumbbell-press", 3, 8, 12, 90, { rir: 1 }),
        r("cable-crossover", 3, 12, 15, 60, { rir: 1 }),
        r("cable-lateral-raise", 3, 12, 20, 60, { rir: 1 }),
        r("dumbbell-skull-crusher", 3, 10, 12, 60, { rir: 1 }),
        r("triceps-dip", 2, 8, 12, 75, { rir: 1 }),
      ] },
      { day: 4, name: t("Pull B", "Pull B", "Çekme B"), exercises: [
        r("chest-supported-row", 4, 8, 12, 90, { rir: 1 }),
        r("lat-pulldown", 3, 10, 12, 90, { rir: 1 }),
        r("single-arm-cable-row", 3, 10, 12, 60, { rir: 1, note: PER_SIDE }),
        r("reverse-pec-deck", 3, 12, 20, 60, { rir: 1 }),
        r("incline-dumbbell-curl", 3, 10, 12, 60, { rir: 1 }),
        r("cable-curl", 2, 12, 15, 60, { rir: 1 }),
      ] },
      { day: 5, name: t("Beine B", "Legs B", "Bacak B"), exercises: [
        r("hack-squat", 4, 8, 12, 120, { rir: 2, warmup: 1 }),
        r("hip-thrust", 3, 8, 12, 90, { rir: 1 }),
        r("walking-lunge", 3, 10, 12, 90, { rir: 2, note: PER_SIDE }),
        r("leg-extension", 3, 12, 15, 60, { rir: 1 }),
        r("leg-curl-seated", 3, 10, 12, 60, { rir: 1 }),
        r("seated-calf-raise", 4, 12, 15, 60, { rir: 1 }),
      ] },
    ],
  }],
};

// ---------------------------------------------------------------------------
// 5. Kraft mit Grundübungen (4-Wochen-Block)
// ---------------------------------------------------------------------------
const strengthDays = (rpe: number, deload: boolean): TemplateDay[] => {
  const sets = (n: number) => (deload ? Math.max(2, n - 2) : n);
  const base = { rpe: deload ? 6 : rpe };
  return [
    { day: 0, name: t("Kniebeuge und Bankdrücken", "Squat and bench press", "Squat ve bench press"), exercises: [
      r("back-squat", sets(5), 5, 5, 180, { ...base, warmup: 3 }),
      r("bench-press", sets(5), 5, 5, 180, { ...base, warmup: 2 }),
      r("barbell-row", sets(3), 6, 8, 120, { rpe: deload ? 6 : 8 }),
      s("plank", 3, 45, 60),
    ] },
    { day: 2, name: t("Kreuzheben und Schulterdrücken", "Deadlift and overhead press", "Deadlift ve omuz press"), exercises: [
      r("deadlift", sets(3), 5, 5, 210, { ...base, warmup: 3 }),
      r("overhead-press", sets(5), 5, 5, 150, { ...base, warmup: 2 }),
      r("chin-up", sets(3), 6, 8, 120, { rpe: deload ? 6 : 8 }),
      r("back-extension", 3, 10, 12, 75),
    ] },
    { day: 4, name: t("Kniebeuge-Variante und enges Bankdrücken", "Squat variation and close-grip bench", "Squat varyasyonu ve dar tutuş bench"), exercises: [
      r("pause-squat", sets(4), 4, 4, 180, { ...base, warmup: 2, note: t("2 Sekunden Pause in der tiefsten Position.", "2-second pause at the bottom.", "En alt noktada 2 saniye bekle.") }),
      r("close-grip-bench-press", sets(4), 6, 6, 150, { ...base, warmup: 1 }),
      r("romanian-deadlift", sets(3), 8, 8, 120, { rpe: deload ? 6 : 7.5 }),
      r("hanging-knee-raise", 3, 10, 15, 60),
    ] },
  ];
};
const strengthWeek = (rpe: number, label: L10n, deload = false): TemplateWeek => ({
  label, deload,
  phase: deload ? t("Entlastung", "Deload", "Yük azaltma") : t("Kraft", "Strength", "Kuvvet"),
  days: strengthDays(rpe, deload),
});
const strength: TrainingTemplate = {
  kind: "training",
  slug: "kraft-grunduebungen-4-wochen",
  level: "intermediate", goal: "strength", location: "gym", daysPerWeek: 3, minutes: 70,
  name: t("Kraft mit Grundübungen (4 Wochen)", "Strength with compound lifts (4 weeks)", "Temel hareketlerle kuvvet (4 hafta)"),
  summary: t(
    "4-Wochen-Block mit steigender Intensität und Entlastungswoche.",
    "4-week block with rising intensity and a deload week.",
    "Artan yoğunluk ve yük azaltma haftası içeren 4 haftalık blok.",
  ),
  description: t(
    "Kniebeuge, Bankdrücken, Kreuzheben und Schulterdrücken mit wenigen Wiederholungen. Die Intensität steigt über die Belastungsskala (RPE) von Woche 1 bis 3, Woche 4 ist eine Entlastungswoche. Danach den Block mit etwas mehr Gewicht wiederholen.",
    "Squat, bench press, deadlift and overhead press with low reps. Intensity rises via the effort scale (RPE) from week 1 to 3, week 4 is a deload. Then repeat the block with slightly more weight.",
    "Squat, bench press, deadlift ve omuz press düşük tekrarla. Yoğunluk zorluk ölçeğine (RPE) göre 1. haftadan 3. haftaya artar, 4. hafta yük azaltma haftasıdır. Sonra bloğu biraz daha ağırla tekrarla.",
  ),
  goalText: t("Maximalkraft", "Maximum strength", "Maksimal kuvvet"),
  weeks: [
    strengthWeek(7, t("Woche 1", "Week 1", "1. hafta")),
    strengthWeek(8, t("Woche 2", "Week 2", "2. hafta")),
    strengthWeek(9, t("Woche 3", "Week 3", "3. hafta")),
    strengthWeek(6, t("Woche 4", "Week 4", "4. hafta"), true),
  ],
};

// ---------------------------------------------------------------------------
// 6. Fettabbau: Zirkeltraining und Ausdauer
// ---------------------------------------------------------------------------
const FATLOSS_CIRCUIT = { key: "A", mode: "circuit", rounds: 3, rest_exercise_s: 15, rest_round_s: 90, time_cap_s: null, interval_s: null } as const;
const circuitA: TemplateExercise[] = [
  r("goblet-squat", 3, 12, 12, 15, { group: "A" }),
  r("push-up", 3, 8, 12, 15, { group: "A" }),
  r("dumbbell-row", 3, 12, 12, 15, { group: "A", note: PER_SIDE }),
  r("kettlebell-swing", 3, 15, 15, 15, { group: "A" }),
  s("mountain-climber", 3, 30, 90, { group: "A" }),
];
const fatloss: TrainingTemplate = {
  kind: "training",
  slug: "fettabbau-zirkel-ausdauer",
  level: "beginner", goal: "fatloss", location: "gym", daysPerWeek: 5, minutes: 40,
  name: t("Fettabbau: Zirkel und Ausdauer", "Fat loss: circuits and cardio", "Yağ yakımı: devre ve kardiyo"),
  summary: t(
    "3 Zirkeleinheiten plus 2 lockere Ausdauertage für mehr Bewegung.",
    "3 circuit sessions plus 2 easy cardio days for more movement.",
    "Daha fazla hareket için 3 devre antrenmanı ve 2 hafif kardiyo günü.",
  ),
  description: t(
    "Kraftzirkel erhalten die Muskulatur, lockere Ausdauer erhöht den Kalorienverbrauch ohne die Erholung zu stören. Der Zirkel wird als Runde trainiert. Fettabbau entsteht vor allem über die Ernährung – kombiniere den Plan mit einem passenden Ernährungsplan.",
    "Strength circuits preserve muscle, easy cardio raises calorie burn without hurting recovery. Do the circuit in rounds. Fat loss is driven mainly by nutrition – combine this plan with a matching nutrition plan.",
    "Kuvvet devreleri kası korur, hafif kardiyo toparlanmayı bozmadan kalori yakımını artırır. Devreyi turlar hâlinde yap. Yağ kaybı esas olarak beslenmeyle olur; bu planı uygun bir beslenme planıyla birleştir.",
  ),
  goalText: t("Fettabbau bei Muskelerhalt", "Fat loss while keeping muscle", "Kası koruyarak yağ kaybı"),
  weeks: [{
    days: [
      { day: 0, name: t("Zirkel A", "Circuit A", "Devre A"), notes: CIRCUIT_NOTE, circuits: [FATLOSS_CIRCUIT], exercises: circuitA },
      { day: 1, name: t("Ausdauer locker", "Easy cardio", "Hafif kardiyo"), exercises: [
        s("incline-walk", 1, 1800, 0, { note: t("Zügiges Gehen, du kannst dich noch unterhalten.", "Brisk walk, you can still hold a conversation.", "Tempolu yürüyüş, hâlâ konuşabilmelisin.") }),
      ] },
      { day: 2, name: t("Zirkel B", "Circuit B", "Devre B"), notes: CIRCUIT_NOTE, circuits: [FATLOSS_CIRCUIT], exercises: [
        r("walking-lunge", 3, 10, 10, 15, { group: "A", note: PER_SIDE }),
        r("dumbbell-thruster", 3, 10, 12, 15, { group: "A" }),
        r("lat-pulldown", 3, 12, 12, 15, { group: "A" }),
        r("glute-bridge", 3, 15, 15, 15, { group: "A" }),
        r("burpee", 3, 8, 10, 90, { group: "A" }),
      ] },
      { day: 4, name: t("Zirkel A", "Circuit A", "Devre A"), notes: CIRCUIT_NOTE, circuits: [FATLOSS_CIRCUIT], exercises: circuitA },
      { day: 5, name: t("Ausdauer lang", "Long cardio", "Uzun kardiyo"), exercises: [
        s("walking", 1, 2700, 0, { note: t("Spaziergang oder Wanderung im Freien.", "Walk or hike outdoors.", "Açık havada yürüyüş veya doğa yürüyüşü.") }),
      ] },
    ],
  }],
};

// ---------------------------------------------------------------------------
// 7. Unterkörper- und Po-Fokus (4 Tage)
// ---------------------------------------------------------------------------
const glutes: TrainingTemplate = {
  kind: "training",
  slug: "unterkoerper-po-fokus-4-tage",
  level: "intermediate", goal: "muscle", location: "gym", daysPerWeek: 4, minutes: 55,
  name: t("Unterkörper- und Po-Fokus (4 Tage)", "Lower body and glute focus (4 days)", "Alt vücut ve kalça odaklı (4 gün)"),
  summary: t(
    "Drei Beineinheiten mit Po-Schwerpunkt plus ein Oberkörpertag.",
    "Three leg sessions focused on glutes plus one upper-body day.",
    "Kalça odaklı üç bacak antrenmanı ve bir üst vücut günü.",
  ),
  description: t(
    "Gesäß und Beine werden dreimal pro Woche aus verschiedenen Winkeln trainiert, der Oberkörper einmal ausgewogen. Hip Thrust und Kreuzheben-Varianten bilden die Basis. Gewicht steigern, sobald alle Sätze die obere Wiederholungszahl erreichen.",
    "Glutes and legs are trained three times a week from different angles, the upper body once in a balanced way. Hip thrusts and deadlift variations are the base. Add weight once all sets reach the top of the rep range.",
    "Kalça ve bacaklar haftada üç kez farklı açılardan, üst vücut bir kez dengeli şekilde çalışılır. Temel hareketler hip thrust ve deadlift varyasyonlarıdır. Tüm setlerde üst tekrar sayısına ulaşınca ağırlığı artır.",
  ),
  goalText: t("Muskelaufbau Gesäß und Beine", "Glute and leg muscle gain", "Kalça ve bacak kas gelişimi"),
  weeks: [{
    days: [
      { day: 0, name: t("Po-Fokus", "Glute focus", "Kalça odaklı"), exercises: [
        r("hip-thrust", 4, 8, 12, 120, { rir: 2, warmup: 2 }),
        r("romanian-deadlift", 3, 8, 10, 120, { rir: 2 }),
        r("bulgarian-split-squat", 3, 8, 12, 90, { rir: 2, note: PER_SIDE }),
        r("cable-kickback", 3, 12, 15, 45, { rir: 1, note: PER_SIDE }),
        r("hip-abduction-machine", 3, 15, 20, 45, { rir: 1 }),
      ] },
      { day: 1, name: t("Oberkörper", "Upper body", "Üst vücut"), exercises: [
        r("lat-pulldown", 3, 10, 12, 90, { rir: 2 }),
        r("seated-dumbbell-press", 3, 8, 12, 90, { rir: 2 }),
        r("seated-cable-row", 3, 10, 12, 90, { rir: 2 }),
        r("incline-dumbbell-press", 3, 10, 12, 90, { rir: 2 }),
        r("lateral-raise", 3, 12, 15, 60, { rir: 1 }),
        r("dead-bug", 3, 8, 10, 45, { note: PER_SIDE }),
      ] },
      { day: 3, name: t("Beine", "Legs", "Bacak"), exercises: [
        r("back-squat", 4, 6, 10, 150, { rir: 2, warmup: 2 }),
        r("leg-curl-seated", 3, 10, 12, 75, { rir: 1 }),
        r("step-up", 3, 10, 12, 75, { rir: 2, note: PER_SIDE }),
        r("leg-extension", 3, 12, 15, 60, { rir: 1 }),
        r("standing-calf-raise", 3, 12, 15, 60, { rir: 1 }),
      ] },
      { day: 4, name: t("Po und Hüfte", "Glutes and hips", "Kalça ve kalça eklemi"), exercises: [
        r("b-stance-hip-thrust", 3, 10, 12, 90, { rir: 2, note: PER_SIDE }),
        r("kettlebell-deadlift", 3, 10, 12, 90, { rir: 2 }),
        r("cable-pull-through", 3, 12, 15, 60, { rir: 1 }),
        r("curtsy-lunge", 3, 10, 12, 60, { rir: 2, note: PER_SIDE }),
        r("banded-lateral-walk", 3, 15, 15, 45, { note: t("Schritte pro Seite", "Steps per side", "Her yöne adım") }),
        r("frog-pump", 2, 20, 30, 45),
      ] },
    ],
  }],
};

// ---------------------------------------------------------------------------
// 8. Mobilität und Rücken (Büroalltag)
// ---------------------------------------------------------------------------
const mobility: TrainingTemplate = {
  kind: "training",
  slug: "mobilitaet-ruecken-buero",
  level: "beginner", goal: "health", location: "home", daysPerWeek: 3, minutes: 25,
  name: t("Mobilität und Rücken (Büroalltag)", "Mobility and back (office life)", "Mobilite ve sırt (ofis hayatı)"),
  summary: t(
    "Kurze Einheiten gegen Verspannungen durch langes Sitzen.",
    "Short sessions against stiffness from long sitting.",
    "Uzun oturmanın yol açtığı tutukluğa karşı kısa antrenmanlar.",
  ),
  description: t(
    "Zwei ruhige Einheiten im Wechsel mit Mobilisation, Rumpfstabilität und Haltungsübungen. Ohne Geräte, nur Matte und ein leichtes Band. Ersetzt keine Therapie: Bei Schmerzen oder Beschwerden vorher ärztlich abklären lassen.",
    "Two calm sessions alternating mobility, core stability and posture work. No equipment, just a mat and a light band. Not a replacement for therapy: if you have pain or complaints, see a doctor first.",
    "Mobilizasyon, gövde stabilitesi ve duruş egzersizlerinden oluşan iki sakin antrenman dönüşümlü yapılır. Ekipman gerekmez, mat ve hafif bir bant yeterli. Tedavinin yerini tutmaz: Ağrı veya şikâyet varsa önce doktora danış.",
  ),
  goalText: t("Beweglichkeit und gesunder Rücken", "Mobility and a healthy back", "Hareketlilik ve sağlıklı sırt"),
  weeks: [{
    days: [
      { day: 0, name: t("Mobilität A", "Mobility A", "Mobilite A"), exercises: [
        r("cat-cow", 2, 10, 10, 30),
        r("thoracic-rotation", 2, 8, 8, 30, { note: PER_SIDE }),
        r("worlds-greatest-stretch", 2, 5, 5, 30, { note: PER_SIDE }),
        s("hip-flexor-stretch", 2, 45, 15, { note: PER_SIDE }),
        r("bird-dog", 3, 8, 8, 45, { note: PER_SIDE }),
        r("glute-bridge", 3, 12, 15, 45),
        r("wall-slide", 2, 10, 10, 30),
      ] },
      { day: 2, name: t("Mobilität B", "Mobility B", "Mobilite B"), exercises: [
        s("diaphragmatic-breathing", 2, 60, 15),
        r("ninety-ninety", 2, 8, 8, 30, { note: PER_SIDE }),
        r("chin-tuck", 2, 10, 10, 30),
        r("prone-y-t-w", 2, 8, 8, 45),
        r("band-pull-apart", 3, 15, 15, 45),
        s("side-plank", 2, 20, 30, { note: PER_SIDE }),
        s("hamstring-stretch", 2, 45, 15, { note: PER_SIDE }),
        s("childs-pose", 2, 45, 15),
      ] },
      { day: 4, name: t("Mobilität A", "Mobility A", "Mobilite A"), exercises: [
        r("cat-cow", 2, 10, 10, 30),
        r("thoracic-rotation", 2, 8, 8, 30, { note: PER_SIDE }),
        r("worlds-greatest-stretch", 2, 5, 5, 30, { note: PER_SIDE }),
        s("hip-flexor-stretch", 2, 45, 15, { note: PER_SIDE }),
        r("bird-dog", 3, 8, 8, 45, { note: PER_SIDE }),
        r("glute-bridge", 3, 12, 15, 45),
        r("wall-slide", 2, 10, 10, 30),
      ] },
    ],
  }],
};

export const trainingTemplates: TrainingTemplate[] = [beginnerGym, homeTemplate, upperLower, ppl, strength, fatloss, glutes, mobility, ...circuitTemplates];
