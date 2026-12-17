// Fiktiver Sprach-Check-in (nur lokal: E2E, Hilfe-Screenshots, Funktionsvideos). Keine echten Personen.
export const VOICE_TRANSCRIPT = {
  de: "Also, heute morgen 82,4 Kilo. Training lief gut, alle vier Einheiten geschafft, würde sagen neun von zehn. Ernährung so sieben, am Samstag war Geburtstag, da gab's Kuchen. Geschlafen hab ich im Schnitt sieben Stunden, Qualität mittel, so sechs. Energie war gut, acht. Stress eher hoch wegen Arbeit, sieben. Schritte ungefähr neuntausend am Tag. Das linke Knie zwickt bei Ausfallschritten ein bisschen. Nächste Woche bin ich Mittwoch und Donnerstag auf Dienstreise.",
  en: "So, 82.4 kilos this morning. Training went well, got all four sessions in, I'd say nine out of ten. Nutrition about seven, Saturday was a birthday so there was cake. Slept seven hours on average, quality so-so, about six. Energy was good, eight. Stress fairly high because of work, seven. Around nine thousand steps a day. My left knee twinges a bit on lunges. Next week I'm on a business trip Wednesday and Thursday.",
  tr: "Bu sabah 82,4 kilo. Antrenman iyi geçti, dört antrenmanın hepsini yaptım, ondan dokuz diyebilirim. Beslenme yedi gibi, cumartesi doğum günü vardı, pasta yedik. Ortalama yedi saat uyudum, kalite orta, altı gibi. Enerji iyiydi, sekiz. İş yüzünden stres biraz yüksek, yedi. Günde yaklaşık dokuz bin adım. Hamle hareketlerinde sol dizim biraz sızlıyor. Gelecek hafta çarşamba ve perşembe iş seyahatindeyim.",
};

const VALUES = {
  weight: "82.4", training_adherence: "9", nutrition_adherence: "7", sleep_hours: "7", sleep_quality: "6", energy: "8", stress: "7", steps: "9000",
};
const TEXT = {
  de: { week_review: "Alle vier Trainings geschafft, Ernährung bis auf den Geburtstag am Samstag gut.", summary: "Gute Trainingswoche mit allen vier Einheiten und 82,4 kg. Ernährung bis auf einen Geburtstag am Samstag im Plan, Schlaf und Stress eher mittelmäßig wegen der Arbeit. Das linke Knie zwickt bei Ausfallschritten.", points: ["Linkes Knie zwickt bei Ausfallschritten", "Mittwoch und Donnerstag Dienstreise"], note: "Nächste Woche Mittwoch und Donnerstag auf Dienstreise." },
  en: { week_review: "Got all four workouts in, nutrition good apart from the birthday on Saturday.", summary: "Good training week with all four sessions at 82.4 kg. Nutrition on track apart from a birthday on Saturday; sleep and stress so-so because of work. Left knee twinges on lunges.", points: ["Left knee twinges on lunges", "Business trip Wednesday and Thursday"], note: "Business trip next Wednesday and Thursday." },
  tr: { week_review: "Dört antrenmanın hepsini yaptım, cumartesi doğum günü dışında beslenme iyiydi.", summary: "82,4 kg ile dört antrenmanın hepsinin yapıldığı iyi bir hafta. Cumartesi doğum günü dışında beslenme planda; iş nedeniyle uyku ve stres orta düzeyde. Hamle hareketlerinde sol diz sızlıyor.", points: ["Hamlede sol diz sızlıyor", "Çarşamba ve perşembe iş seyahati"], note: "Gelecek hafta çarşamba ve perşembe iş seyahatindeyim." },
};

/** Antwort des (gefälschten) Modells: nur Fragen, die im Kontext vorkommen. */
export function voiceAiResponse(locale, contextText) {
  const keys = [...contextText.matchAll(/key=([a-z0-9_]+)/g)].map((m) => m[1]);
  const tx = TEXT[locale] ?? TEXT.de;
  const answers = keys.flatMap((k) => {
    const base = k.replace(/_\d+$/, "");
    if (VALUES[base]) return [{ key: k, value: VALUES[base] }];
    if (base === "week_review") return [{ key: k, value: tx.week_review }];
    return [];
  });
  return { answers, summary: tx.summary, points: tx.points, note: tx.note };
}
