/**
 * Funktionen mit stummem Kurzvideo: public/videos/funktionen/<sprache>/<id>.mp4 (16:9), <id>-hoch.mp4 (9:16) und
 * <id>.webp (Vorschaubild), erzeugt mit scripts/videos. Die ID ist `<weg>-<funktion>`, wobei <funktion> der Schlüssel
 * aus marketing.features (Coach) bzw. marketing.featuresSelf (Selbst-Tracker) ist.
 */
export const FEATURE_VIDEOS = new Set([
  "coach-clients", "coach-training", "coach-templates", "coach-exerciseVideos", "coach-running", "coach-circuits", "coach-formCheck", "coach-checkins", "coach-voiceCheckin", "coach-progress",
  "coach-nutrition", "coach-mealPhotos", "coach-menuScan", "coach-fridge", "coach-nutritionGoals", "coach-shopping", "coach-booking", "coach-leadQuiz", "coach-invoiceExport", "coach-dictation",
  "coach-privacy", "coach-communication", "coach-chatReply", "coach-challenges", "coach-loyalty", "coach-socialPost", "coach-churnRadar", "coach-appBranding", "coach-substitution", "coach-menu", "coach-cycleSync", "coach-aiPlan", "coach-revenue", "coach-forecast", "coach-recovery", "coach-coachInsights", "coach-goalContract", "coach-coachDay", "coach-coachPlans", "coach-coachSpeed", "coach-siteGrowth", "coach-coachFeedback", "coach-iosApp",
  "self-forecast", "self-training", "self-trainingTools", "self-running", "self-circuits", "self-formCheck", "self-photos", "self-progress", "self-habits", "self-achievements", "self-weekRecap", "self-yearReview",
  "self-dailyCheck", "self-nutrition", "self-mealPhotos", "self-menuScan", "self-fridge", "self-nutritionGoals", "self-shopping", "self-coachFinder", "self-passkey", "self-cycleSync", "self-recovery", "self-trainingModes", "self-appMenu", "self-nutritionSmart", "self-nutriTools", "self-insights", "self-trainingCompass", "self-everyday", "self-postureTimelapse", "self-together", "self-gymTools", "self-nutriExtra", "self-wishes", "self-habitPlans", "self-deviceSwitch", "self-offlineTraining", "self-familyDevices", "self-nutriLabel", "self-iosApp",
]);

/** Zuordnung der Videos zu den Coach-Bereichen der Seite /funktionen (site.features.groups.<bereich>); Selbst-Tracker-Videos zeigt der Weg „Für Selbst-Tracker“ je Funktion. */
export const FEATURE_GROUP_VIDEOS: Record<string, readonly string[]> = {
  clients: ["coach-clients", "coach-iosApp", "coach-coachDay", "coach-coachFeedback", "coach-churnRadar", "coach-coachInsights", "coach-goalContract", "coach-menu", "self-appMenu"],
  training: ["coach-training", "coach-coachPlans", "coach-aiPlan", "coach-templates", "coach-exerciseVideos", "coach-running", "coach-circuits", "coach-formCheck", "coach-recovery", "coach-cycleSync"],
  tracker: ["self-training", "self-trainingTools", "self-formCheck", "self-circuits", "self-running", "self-recovery", "self-trainingModes", "self-offlineTraining", "self-cycleSync"],
  nutrition: ["coach-nutrition", "coach-mealPhotos", "coach-menuScan", "coach-fridge", "coach-nutritionGoals", "coach-shopping"],
  checkins: ["coach-checkins", "coach-coachSpeed", "coach-voiceCheckin", "coach-dictation"],
  progress: ["coach-progress", "coach-forecast", "self-photos", "self-achievements", "self-weekRecap", "self-yearReview"],
  communication: ["coach-communication", "coach-chatReply", "coach-challenges", "coach-loyalty"],
  business: ["coach-revenue", "coach-booking", "coach-leadQuiz", "coach-siteGrowth", "coach-invoiceExport", "coach-socialPost"],
  team: ["coach-appBranding", "coach-substitution"],
  privacy: ["coach-privacy", "self-passkey", "self-deviceSwitch", "self-familyDevices"],
};

/** Übersetzungsschlüssel des Titels zu einer Video-ID. */
export const featureVideoTitleKey = (id: string) => {
  const [path, ...rest] = id.split("-");
  return `${path === "self" ? "marketing.featuresSelf" : "marketing.features"}.${rest.join("-")}.title`;
};
