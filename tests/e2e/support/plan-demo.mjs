// Feste, fiktive Antwort für den KI-Planentwurf (nur lokale Tests, Hilfe-Screenshots und Funktionsvideos).
// Übungen per Slug der globalen Bibliothek, Lebensmittel per BLS-Code der kuratierten Grunddatenbank.

const T = {
  de: {
    summary: "Ganzkörpertraining an drei Tagen gibt jeder Muskelgruppe genug Reiz für den Aufbau und lässt dazwischen Zeit zur Erholung. Wegen der Kniebeschwerden stehen hüftdominante Übungen und kontrollierte Kniebeugen mit begrenzter Tiefe im Vordergrund. Die Ernährung ist vegetarisch, eiweißreich und an Trainingstagen etwas kohlenhydratreicher.",
    considerations: [
      "Knie links: Kniebeuge und Ausfallschritte nur schmerzfrei und bis etwa 90 Grad, bei Beschwerden auf Beinpresse mit kleinerem Bewegungsumfang wechseln.",
      "Startgewichte in Woche 1 konservativ wählen (2–3 Wiederholungen in Reserve).",
      "Kalorienbedarf aus Gewicht 64,5 kg und Ziel geschätzt – nach 2 Wochen anhand des Gewichtsverlaufs prüfen.",
      "Laut Anamnese laktosefrei verträglich: Skyr und Quark ggf. durch laktosefreie Varianten ersetzen.",
    ],
    training: { name: "Ganzkörper 3×/Woche – knieschonend", goal: "Muskelaufbau mit knieschonender Übungsauswahl", description: "Drei Ganzkörpereinheiten mit Fokus auf Gesäß, Rücken und Oberkörper. Woche 2 und 3 steigern das Volumen, Woche 4 entlastet." },
    weeks: ["Woche 1 – Einstieg", "Woche 2 – Aufbau", "Woche 3 – Steigerung", "Woche 4 – Entlastung"],
    days: ["Ganzkörper A", "Ganzkörper B", "Ganzkörper C"],
    notes: { squat: "Nur bis ca. 90 Grad, schmerzfrei", hinge: "Rücken gerade, Knie leicht gebeugt", core: "" },
    nutrition: { name: "Vegetarisch 2.100 kcal, eiweißreich", description: "Mehr Kohlenhydrate an Trainingstagen, an Ruhetagen etwas weniger. Rund 125 g Eiweiß pro Tag aus Milchprodukten, Hülsenfrüchten und Tofu." },
    dayNames: ["Trainingstag", "Ruhetag"],
    meals: ["Frühstück", "Mittagessen", "Snack", "Abendessen"],
    dayNote: "Reis, Nudeln und Haferflocken roh gewogen.",
  },
  en: {
    summary: "Full-body training on three days gives every muscle group enough stimulus to grow while leaving time to recover in between. Because of the knee issue, hip-dominant exercises and controlled squats with limited depth take priority. Nutrition is vegetarian, high in protein and slightly higher in carbs on training days.",
    considerations: [
      "Left knee: squats and lunges only pain-free and to about 90 degrees; switch to the leg press with a smaller range of motion if it hurts.",
      "Choose conservative starting weights in week 1 (2–3 reps in reserve).",
      "Calorie needs estimated from 64.5 kg body weight and the goal – check after 2 weeks based on the weight trend.",
      "Intake form mentions lactose intolerance: replace skyr and quark with lactose-free versions if needed.",
    ],
    training: { name: "Full body 3×/week – knee-friendly", goal: "Muscle gain with knee-friendly exercise selection", description: "Three full-body sessions focusing on glutes, back and upper body. Weeks 2 and 3 increase volume, week 4 is a deload." },
    weeks: ["Week 1 – Start", "Week 2 – Build", "Week 3 – Progress", "Week 4 – Deload"],
    days: ["Full body A", "Full body B", "Full body C"],
    notes: { squat: "Only to about 90 degrees, pain-free", hinge: "Back straight, knees slightly bent", core: "" },
    nutrition: { name: "Vegetarian 2,100 kcal, high protein", description: "More carbs on training days, slightly fewer on rest days. About 125 g of protein per day from dairy, legumes and tofu." },
    dayNames: ["Training day", "Rest day"],
    meals: ["Breakfast", "Lunch", "Snack", "Dinner"],
    dayNote: "Weigh rice, pasta and oats raw.",
  },
  tr: {
    summary: "Haftada üç gün tüm vücut antrenmanı her kas grubuna gelişim için yeterli uyarı verir ve aralarda toparlanmaya zaman bırakır. Diz şikâyeti nedeniyle kalça ağırlıklı egzersizler ve sınırlı derinlikte kontrollü squat ön planda. Beslenme vejetaryen, protein açısından zengin ve antrenman günlerinde biraz daha fazla karbonhidrat içerir.",
    considerations: [
      "Sol diz: squat ve lunge yalnızca ağrısız ve yaklaşık 90 dereceye kadar; ağrı olursa daha küçük hareket açıklığıyla leg press'e geç.",
      "1. haftada başlangıç ağırlıklarını temkinli seç (2–3 tekrar rezerv).",
      "Kalori ihtiyacı 64,5 kg vücut ağırlığı ve hedeften tahmin edildi – 2 hafta sonra kilo gidişatına göre kontrol et.",
      "Anamnezde laktoz hassasiyeti belirtilmiş: gerekirse skyr ve lor peynirini laktozsuz çeşitlerle değiştir.",
    ],
    training: { name: "Tüm vücut haftada 3× – diz dostu", goal: "Diz dostu egzersiz seçimiyle kas gelişimi", description: "Kalça, sırt ve üst vücuda odaklanan üç tüm vücut seansı. 2. ve 3. hafta hacmi artırır, 4. hafta hafifletme haftasıdır." },
    weeks: ["1. hafta – Başlangıç", "2. hafta – Gelişim", "3. hafta – Artış", "4. hafta – Hafifletme"],
    days: ["Tüm vücut A", "Tüm vücut B", "Tüm vücut C"],
    notes: { squat: "Yalnızca yaklaşık 90 dereceye kadar, ağrısız", hinge: "Sırt düz, dizler hafif bükülü", core: "" },
    nutrition: { name: "Vejetaryen 2.100 kcal, yüksek protein", description: "Antrenman günlerinde daha fazla, dinlenme günlerinde biraz daha az karbonhidrat. Süt ürünleri, baklagiller ve tofudan günde yaklaşık 125 g protein." },
    dayNames: ["Antrenman günü", "Dinlenme günü"],
    meals: ["Kahvaltı", "Öğle yemeği", "Ara öğün", "Akşam yemeği"],
    dayNote: "Pirinç, makarna ve yulafı çiğ tart.",
  },
};

const ex = (slug, sets, reps, rest, rir, notes = "") => ({ slug, sets, reps_min: reps[0], reps_max: reps[1], seconds: 0, rest_seconds: rest, rir, notes });
const timed = (slug, sets, seconds, rest) => ({ slug, sets, reps_min: 0, reps_max: 0, seconds, rest_seconds: rest, rir: -1, notes: "" });
const i = (code, amount) => ({ code, amount });

/** Antwort im Format der strukturierten Ausgabe (planOutputSchema). */
export function planAiResponse(locale, mode = "both") {
  const L = T[locale] ?? T.de;
  const out = { summary: L.summary, considerations: L.considerations, medical_flag: true };
  if (mode !== "nutrition") {
    out.training = {
      ...L.training,
      progression: [
        { label: L.weeks[0], sets_delta: 0, rir_delta: 0, is_deload: false },
        { label: L.weeks[1], sets_delta: 0, rir_delta: -1, is_deload: false },
        { label: L.weeks[2], sets_delta: 1, rir_delta: -1, is_deload: false },
        { label: L.weeks[3], sets_delta: -1, rir_delta: 1, is_deload: true },
      ],
      days: [
        { day_index: 0, name: L.days[0], notes: "", exercises: [
          ex("goblet-squat", 3, [8, 12], 90, 3, L.notes.squat), ex("dumbbell-bench-press", 3, [8, 12], 90, 2),
          ex("lat-pulldown", 3, [10, 12], 90, 2), ex("hip-thrust", 3, [10, 12], 90, 2), timed("plank", 3, 40, 45),
        ] },
        { day_index: 2, name: L.days[1], notes: "", exercises: [
          ex("romanian-deadlift", 3, [8, 10], 120, 3, L.notes.hinge), ex("incline-dumbbell-press", 3, [10, 12], 90, 2),
          ex("seated-cable-row", 3, [10, 12], 90, 2), ex("glute-bridge", 3, [12, 15], 60, 2), ex("dead-bug", 3, [10, 12], 45, 2),
        ] },
        { day_index: 4, name: L.days[2], notes: "", exercises: [
          ex("leg-press", 3, [10, 12], 90, 3, L.notes.squat), ex("push-up", 3, [8, 12], 60, 2),
          ex("face-pull", 3, [12, 15], 60, 2), ex("cable-pull-through", 3, [12, 15], 60, 2), timed("side-plank", 2, 30, 30),
        ] },
      ],
    };
  }
  if (mode !== "training") {
    const [b, l, s, d] = L.meals;
    out.nutrition = {
      ...L.nutrition,
      days: [
        { kind: "training", name: L.dayNames[0], weekdays: [0, 2, 4], kcal: 2100, protein_g: 125, carbs_g: 250, fat_g: 62, fiber_g: 35, water_ml: 2500, notes: L.dayNote, meals: [
          { slot: "breakfast", name: b, time: "07:30", items: [i("C133000", 70), i("M710100", 250), i("F304100", 100), i("H210100", 15)] },
          { slot: "lunch", name: l, time: "12:30", items: [i("C351000", 75), i("H720902", 150), i("G312100", 200), i("Q120000", 10)] },
          { slot: "snack", name: s, time: "16:00", items: [i("M713100", 200), i("F503100", 120)] },
          { slot: "dinner", name: d, time: "19:00", items: [i("H861000", 180), i("E510000", 80), i("G582100", 150), i("G543100", 100)] },
        ] },
        { kind: "rest", name: L.dayNames[1], weekdays: [1, 3, 5, 6], kcal: 1850, protein_g: 120, carbs_g: 190, fat_g: 62, fiber_g: 35, water_ml: 2300, notes: L.dayNote, meals: [
          { slot: "breakfast", name: b, time: "08:00", items: [i("C133000", 50), i("M710100", 250), i("F301100", 150), i("H480100", 10)] },
          { slot: "lunch", name: l, time: "12:30", items: [i("H730132", 200), i("C118000", 50), i("G211100", 100), i("Q120000", 10)] },
          { slot: "snack", name: s, time: "16:00", items: [i("M711100", 200), i("F110100", 150)] },
          { slot: "dinner", name: d, time: "19:00", items: [i("E111100", 120), i("B101000", 80), i("G561100", 150), i("M012200", 30)] },
        ] },
      ],
    };
  }
  return out;
}
