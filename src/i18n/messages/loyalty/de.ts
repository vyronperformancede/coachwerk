/** Kundenbindung: Jahresrückblick u. a. (Kunden-App). */
export const deLoyalty = {
  yearReview: {
    action: "Jahresrückblick",
    title: "Dein Jahr {year}",
    subtitle: "Dein Trainingsjahr als Bild im {product}-Look – für deine Story oder deinen Feed. Du entscheidest, was zu sehen ist.",
    year: "Jahr",
    statsLabel: "Was soll zu sehen sein?",
    statsHint: "Nichts ist vorausgewählt. Wähle bis zu {max} Werte. Angeboten werden nur Werte, zu denen es in diesem Jahr Einträge gibt.",
    noStats: "Für dieses Jahr gibt es noch nichts zu zeigen. Schließe ein Training ab oder trage Cardio, Gewohnheiten oder Ernährung ein – dann erscheint hier dein Jahr.",
    privacy: "Körpergewicht und Gesundheitswerte sind bewusst nicht dabei. Das Bild wird nur für dich erstellt; wir speichern es nicht. Teile nur, was du öffentlich zeigen möchtest.",
    previewAlt: "Vorschau des Jahresrückblicks",
    fileName: "jahresrueckblick",
    shareText: "Mein Jahr {year} mit {product}",
    stats: {
      workouts: "Trainings",
      training_hours: "Stunden Training",
      volume_kg: "Gewicht bewegt",
      records: "Neue Bestleistungen",
      week_streak: "Trainingswochen am Stück",
      active_days: "Aktive Tage",
      habit_checks: "Gewohnheiten erledigt",
      activities: "Cardio-Einheiten",
      activity_km: "Cardio-Strecke",
      nutrition_days: "Tage Ernährung erfasst",
      checkins: "Check-ins",
      badges: "Neue Abzeichen",
      top_exercise: "Lieblingsübung",
    },
    units: { kg: "kg", t: "t", lb: "lb", km: "km", mi: "mi", sets: "{count} Sätze" },
    card: {
      title: "Mein Jahr {year}",
      titleName: "{name} · Jahr {year}",
      empty: "Das nächste Jahr wird stark.",
      cta: "Starte dein Jahr mit {product}",
    },
    teaser: {
      title: "Dein Jahr {year} ist fertig",
      text: "Sieh dir an, was du dieses Jahr geschafft hast, und teile es als Story.",
      cta: "Jahresrückblick ansehen",
    },
  },
};
export type LoyaltyMessages = typeof deLoyalty;
