/**
 * Funktionen mit stummem Kurzvideo: public/videos/funktionen/<sprache>/<id>.mp4 (16:9), <id>-hoch.mp4 (9:16) und
 * <id>.webp (Vorschaubild), erzeugt mit scripts/videos. Die ID ist `<weg>-<funktion>`, wobei <funktion> der Schlüssel
 * aus marketing.features (Coach) bzw. marketing.featuresSelf (Selbst-Tracker) ist.
 */
export const FEATURE_VIDEOS = new Set([
  "coach-clients", "coach-training", "coach-templates", "coach-exerciseVideos", "coach-checkins", "coach-progress",
  "coach-nutrition", "coach-mealPhotos", "coach-nutritionGoals", "coach-booking", "coach-invoiceExport", "coach-dictation",
  "coach-privacy", "coach-communication", "coach-loyalty", "coach-menu",
  "self-training", "self-trainingTools", "self-photos", "self-progress", "self-habits", "self-achievements", "self-yearReview",
  "self-dailyCheck", "self-nutrition", "self-mealPhotos", "self-nutritionGoals", "self-coachFinder",
]);

/** Zuordnung der Videos zu den Bereichen der Seite /funktionen (site.features.groups.<bereich>). */
export const FEATURE_GROUP_VIDEOS: Record<string, readonly string[]> = {
  clients: ["coach-clients", "coach-menu"],
  training: ["coach-training", "coach-templates", "coach-exerciseVideos"],
  tracker: ["self-training", "self-trainingTools"],
  nutrition: ["coach-nutrition", "coach-mealPhotos", "coach-nutritionGoals"],
  checkins: ["coach-checkins", "coach-dictation"],
  progress: ["coach-progress", "self-photos", "self-achievements", "self-yearReview"],
  communication: ["coach-communication", "coach-loyalty"],
  business: ["coach-booking", "coach-invoiceExport"],
  privacy: ["coach-privacy"],
  selfTracking: ["self-progress", "self-habits", "self-dailyCheck", "self-nutrition", "self-mealPhotos", "self-nutritionGoals", "self-coachFinder"],
};

/** Übersetzungsschlüssel des Titels zu einer Video-ID. */
export const featureVideoTitleKey = (id: string) => {
  const [path, ...rest] = id.split("-");
  return `${path === "self" ? "marketing.featuresSelf" : "marketing.features"}.${rest.join("-")}.title`;
};
