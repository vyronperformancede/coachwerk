/**
 * Fertige Ernährungspläne der Vorlagen-Bibliothek. Lebensmittel stammen aus der Grunddatenbank (BLS 4.0),
 * Nährwerte werden nie hier hinterlegt, sondern immer aus der Datenbank berechnet. Die Zielwerte der Tagestypen
 * sind gerundete Richtwerte, die zu den Mahlzeiten passen (geprüft im Unit-Test).
 * Allgemeine Beispiele für gesunde Erwachsene – der Coach passt Mengen individuell an.
 */
import type { L10n, NutritionTemplate } from "./types";

const t = (de: string, en: string, tr: string): L10n => ({ de, en, tr });
const i = (code: string, amount: number) => ({ code, amount });

const RAW_NOTE = t("Reis, Nudeln und Getreide roh gewogen.", "Weigh rice, pasta and grains raw.", "Pirinç, makarna ve tahılları çiğ tart.");
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];

const BREAKFAST = t("Frühstück", "Breakfast", "Kahvaltı");
const LUNCH = t("Mittagessen", "Lunch", "Öğle yemeği");
const DINNER = t("Abendessen", "Dinner", "Akşam yemeği");
const SNACK = t("Snack", "Snack", "Ara öğün");
const LATE = t("Spätmahlzeit", "Evening snack", "Gece ara öğünü");

const fatloss: NutritionTemplate = {
  kind: "nutrition",
  slug: "fettabbau-1800-kcal",
  goal: "fatloss", kcal: 1800, vegetarian: false,
  name: t("Fettabbau 1.800 kcal, eiweißreich", "Fat loss 1,800 kcal, high protein", "Yağ kaybı 1.800 kcal, yüksek protein"),
  summary: t(
    "Sättigende Mahlzeiten mit viel Eiweiß und Gemüse für ein moderates Defizit.",
    "Filling meals with plenty of protein and vegetables for a moderate deficit.",
    "Ölçülü bir açık için bol protein ve sebze içeren doyurucu öğünler.",
  ),
  description: t(
    "Fünf Mahlzeiten mit rund 140 g Eiweiß. Geeignet als Startpunkt für viele Frauen und leichtere Männer im Kaloriendefizit. Kalorien und Mengen bitte an Körpergewicht, Alltag und Fortschritt anpassen.",
    "Five meals with about 140 g of protein. A good starting point for many women and lighter men in a calorie deficit. Please adjust calories and amounts to body weight, daily activity and progress.",
    "Yaklaşık 140 g protein içeren beş öğün. Kalori açığındaki birçok kadın ve daha hafif erkek için iyi bir başlangıç noktası. Kalori ve miktarları vücut ağırlığına, günlük aktiviteye ve ilerlemeye göre ayarla.",
  ),
  days: [{
    name: t("Jeder Tag", "Every day", "Her gün"), kind: "custom", weekdays: EVERY_DAY,
    targets: { kcal: 1800, protein: 140, carbs: 175, fat: 50, fiber: 35, water: 2500 },
    notes: RAW_NOTE,
    meals: [
      { slot: "breakfast", time: "07:30", name: BREAKFAST, items: [i("M710100", 250), i("C133000", 40), i("F304100", 100), i("H480100", 10)] },
      { slot: "lunch", time: "12:30", name: LUNCH, items: [i("V416100", 150), i("C351000", 60), i("G312100", 200), i("Q120000", 10)] },
      { slot: "snack", time: "16:00", name: SNACK, items: [i("F110100", 150), i("H210100", 15)] },
      { slot: "dinner", time: "19:00", name: DINNER, items: [i("T410100", 125), i("K110100", 250), i("G582100", 150), i("G543100", 100)] },
      { slot: "snack", time: "21:00", name: LATE, items: [i("M713100", 200), i("F301100", 100)] },
    ],
  }],
};

const muscle: NutritionTemplate = {
  kind: "nutrition",
  slug: "muskelaufbau-3000-kcal",
  goal: "muscle", kcal: 3000, vegetarian: false,
  name: t("Muskelaufbau 3.000 kcal (Trainings- und Ruhetag)", "Muscle gain 3,000 kcal (training and rest day)", "Kas gelişimi 3.000 kcal (antrenman ve dinlenme günü)"),
  summary: t(
    "Mehr Kohlenhydrate an Trainingstagen, etwas weniger an Ruhetagen.",
    "More carbs on training days, slightly fewer on rest days.",
    "Antrenman günlerinde daha fazla, dinlenme günlerinde biraz daha az karbonhidrat.",
  ),
  description: t(
    "Zwei Tagestypen für einen leichten Kalorienüberschuss: Trainingstag mit rund 3.000 kcal, Ruhetag mit rund 2.500 kcal, jeweils mit viel Eiweiß. Gedacht für Männer mit 75–90 kg, die regelmäßig Krafttraining machen.",
    "Two day types for a slight calorie surplus: training day with about 3,000 kcal, rest day with about 2,500 kcal, both high in protein. Designed for men weighing 75–90 kg who lift regularly.",
    "Hafif kalori fazlası için iki gün tipi: yaklaşık 3.000 kcal antrenman günü, yaklaşık 2.500 kcal dinlenme günü, ikisi de yüksek proteinli. Düzenli ağırlık çalışan 75–90 kg erkekler için tasarlandı.",
  ),
  days: [
    {
      name: t("Trainingstag", "Training day", "Antrenman günü"), kind: "training", weekdays: [0, 1, 3, 4],
      targets: { kcal: 3000, protein: 200, carbs: 330, fat: 80, fiber: 40, water: 3500 },
      notes: RAW_NOTE,
      meals: [
        { slot: "breakfast", time: "07:00", name: BREAKFAST, items: [i("C133000", 90), i("M111200", 300), i("F503100", 120), i("H880200", 20)] },
        { slot: "lunch", time: "12:30", name: LUNCH, items: [i("V416100", 200), i("C352000", 110), i("G312100", 150), i("Q120000", 10)] },
        { slot: "snack", time: "15:30", name: SNACK, items: [i("B101000", 100), i("M711100", 200), i("G561100", 100)] },
        { slot: "pre_workout", time: "17:30", name: t("Vor dem Training", "Pre-workout", "Antrenman öncesi"), items: [i("F503100", 120), i("M141200", 150)] },
        { slot: "post_workout", time: "20:00", name: t("Nach dem Training", "Post-workout", "Antrenman sonrası"), items: [i("U010100", 125), i("E401000", 100), i("G561100", 150), i("M306400", 15)] },
        { slot: "snack", time: "22:00", name: LATE, items: [i("M713100", 250), i("H210100", 25)] },
      ],
    },
    {
      name: t("Ruhetag", "Rest day", "Dinlenme günü"), kind: "rest", weekdays: [2, 5, 6],
      targets: { kcal: 2500, protein: 185, carbs: 245, fat: 75, fiber: 40, water: 3000 },
      notes: RAW_NOTE,
      meals: [
        { slot: "breakfast", time: "08:00", name: BREAKFAST, items: [i("C133000", 70), i("M111200", 250), i("F304100", 100), i("H880200", 20)] },
        { slot: "lunch", time: "12:30", name: LUNCH, items: [i("V416100", 200), i("C352000", 80), i("G312100", 200), i("Q120000", 10)] },
        { slot: "snack", time: "16:00", name: SNACK, items: [i("B101000", 100), i("M711100", 200), i("G561100", 100)] },
        { slot: "dinner", time: "19:00", name: DINNER, items: [i("T410100", 150), i("K420100", 250), i("G211100", 100), i("Q120000", 5)] },
        { slot: "snack", time: "21:30", name: LATE, items: [i("M713100", 250), i("H210100", 25)] },
      ],
    },
  ],
};

const vegetarian: NutritionTemplate = {
  kind: "nutrition",
  slug: "vegetarisch-2000-kcal",
  goal: "vegetarian", kcal: 2000, vegetarian: true,
  name: t("Vegetarisch 2.000 kcal", "Vegetarian 2,000 kcal", "Vejetaryen 2.000 kcal"),
  summary: t(
    "Ohne Fleisch und Fisch, trotz allem rund 135 g Eiweiß am Tag.",
    "No meat or fish, still about 135 g of protein a day.",
    "Et ve balık yok, yine de günde yaklaşık 135 g protein.",
  ),
  description: t(
    "Eiweiß aus Skyr, Hüttenkäse, Tofu, Linsen und Eiern, dazu viele Ballaststoffe aus Vollkorn und Gemüse. Passt zur Gewichtserhaltung oder einem leichten Defizit, je nach Person.",
    "Protein from skyr, cottage cheese, tofu, lentils and eggs, plus plenty of fibre from whole grains and vegetables. Suits weight maintenance or a slight deficit, depending on the person.",
    "Protein skyr, süzme lor peyniri, tofu, mercimek ve yumurtadan; tam tahıl ve sebzelerden bol lif. Kişiye göre kilo korumaya veya hafif bir açığa uygundur.",
  ),
  days: [{
    name: t("Jeder Tag", "Every day", "Her gün"), kind: "custom", weekdays: EVERY_DAY,
    targets: { kcal: 2000, protein: 135, carbs: 210, fat: 60, fiber: 40, water: 2500 },
    notes: RAW_NOTE,
    meals: [
      { slot: "breakfast", time: "07:30", name: BREAKFAST, items: [i("M710100", 250), i("C133000", 50), i("F301100", 100), i("H120100", 10)] },
      { slot: "lunch", time: "12:30", name: LUNCH, items: [i("H861000", 180), i("C118000", 60), i("G543100", 150), i("G211100", 80), i("Q120000", 10)] },
      { slot: "snack", time: "16:00", name: SNACK, items: [i("B101000", 50), i("M711100", 150), i("G520100", 100)] },
      { slot: "dinner", time: "19:00", name: DINNER, items: [i("H730132", 200), i("C351000", 50), i("G620100", 100), i("G480100", 50), i("Q120000", 5)] },
      { slot: "snack", time: "21:00", name: LATE, items: [i("E111132", 120), i("F110100", 150)] },
    ],
  }],
};

const mediterranean: NutritionTemplate = {
  kind: "nutrition",
  slug: "mediterran-ausgewogen-2100-kcal",
  goal: "balanced", kcal: 2100, vegetarian: false,
  name: t("Mediterran ausgewogen 2.100 kcal", "Balanced Mediterranean 2,100 kcal", "Dengeli Akdeniz usulü 2.100 kcal"),
  summary: t(
    "Frühstück mit Feta und Oliven, Bulgur, Linsen und viel Olivenöl-Gemüse.",
    "Breakfast with feta and olives, bulgur, lentils and lots of olive-oil vegetables.",
    "Beyaz peynir ve zeytinli kahvaltı, bulgur, mercimek ve bol zeytinyağlı sebze.",
  ),
  description: t(
    "Vier Mahlzeiten im Stil der Mittelmeer- und türkischen Küche zur Gewichtserhaltung. Viele gesunde Fette, Hülsenfrüchte und Gemüse. Ein guter Plan für Kundinnen und Kunden, die lieber normal essen als streng zu zählen.",
    "Four meals in the style of Mediterranean and Turkish cuisine for weight maintenance. Plenty of healthy fats, legumes and vegetables. A good plan for clients who prefer eating normally to strict counting.",
    "Kilo korumak için Akdeniz ve Türk mutfağı tarzında dört öğün. Bol sağlıklı yağ, baklagil ve sebze. Sıkı sayım yerine normal beslenmeyi tercih eden danışanlar için iyi bir plan.",
  ),
  days: [{
    name: t("Jeder Tag", "Every day", "Her gün"), kind: "custom", weekdays: EVERY_DAY,
    targets: { kcal: 2100, protein: 125, carbs: 205, fat: 75, fiber: 40, water: 2500 },
    notes: RAW_NOTE,
    meals: [
      { slot: "breakfast", time: "08:00", name: BREAKFAST, items: [i("B101000", 100), i("M012200", 40), i("E111132", 60), i("G561100", 120), i("G520100", 100), i("H510802", 20)] },
      { slot: "lunch", time: "13:00", name: LUNCH, items: [i("V416172", 150), i("C119100", 80), i("G541100", 100), i("G561100", 100), i("Q120000", 15)] },
      { slot: "snack", time: "16:30", name: SNACK, items: [i("M141300", 200), i("F603100", 150), i("H120100", 20)] },
      { slot: "dinner", time: "19:30", name: DINNER, items: [i("H730132", 250), i("G510100", 150), i("G582100", 100), i("Q120000", 10), i("B782100", 60)] },
    ],
  }],
};

export const nutritionTemplates: NutritionTemplate[] = [fatloss, muscle, vegetarian, mediterranean];
