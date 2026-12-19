import { CloudDownload, CalendarHeart, ChefHat, HeartPulse, Camera, Clapperboard, ShoppingBasket, ScanText, Footprints, Repeat, ScanEye, Dumbbell, LineChart, ListTodo, Medal, Salad, Smile, Sparkles, Timer, TimerReset, UserSearch, CalendarClock, Luggage, PanelsTopLeft, PiggyBank, Lightbulb, Link2, Compass, Puzzle, Sun, PersonStanding, LockKeyhole, Crown, Flame, Swords, QrCode, ShieldCheck, Smartphone } from "lucide-react";

/** Funktionen für Selbst-Tracker, jeweils mit dem kleinsten Nutzer-Abo, das sie enthält (siehe Preisseite). */
export const SELF_FEATURES = [
  { key: "training", Icon: Dumbbell, from: "basic" },
  { key: "trainingTools", Icon: TimerReset, from: "basic" },
  { key: "running", Icon: Footprints, from: "basic" },
  { key: "circuits", Icon: Repeat, from: "basic" },
  { key: "formCheck", Icon: ScanEye, from: "basic" },
  { key: "recovery", Icon: HeartPulse, from: "basic" },
  { key: "trainingModes", Icon: Luggage, from: "basic" },
  { key: "progress", Icon: LineChart, from: "basic" },
  { key: "forecast", Icon: CalendarClock, from: "basic" },
  { key: "habits", Icon: ListTodo, from: "basic" },
  { key: "achievements", Icon: Medal, from: "basic" },
  { key: "weekRecap", Icon: Clapperboard, from: "basic" },
  { key: "yearReview", Icon: Sparkles, from: "basic" },
  { key: "dailyCheck", Icon: Smile, from: "basic" },
  { key: "appMenu", Icon: PanelsTopLeft, from: "basic" },
  { key: "trainingCompass", Icon: Compass, from: "basic" },
  { key: "everyday", Icon: Sun, from: "basic" },
  { key: "postureTimelapse", Icon: PersonStanding, from: "basic" },
  { key: "appLock", Icon: LockKeyhole, from: "basic" },
  { key: "together", Icon: Crown, from: "basic" },
  { key: "gymTools", Icon: Flame, from: "basic" },
  { key: "offlineTraining", Icon: CloudDownload, from: "basic" },
  { key: "wishes", Icon: Sparkles, from: "basic" },
  { key: "deviceSwitch", Icon: QrCode, from: "basic" },
  { key: "familyDevices", Icon: ShieldCheck, from: "basic" },
  { key: "iosApp", Icon: Smartphone, from: "basic" },
  { key: "insights", Icon: Lightbulb, from: "basic" },
  { key: "habitPlans", Icon: Link2, from: "basic" },
  { key: "cycleSync", Icon: CalendarHeart, from: "basic" },
  { key: "nutrition", Icon: Salad, from: "plus" },
  { key: "mealPhotos", Icon: Camera, from: "plus" },
  { key: "menuScan", Icon: ScanText, from: "plus" },
  { key: "fridge", Icon: ChefHat, from: "plus" },
  { key: "nutritionGoals", Icon: Timer, from: "plus" },
  { key: "nutritionSmart", Icon: PiggyBank, from: "plus" },
  { key: "nutriTools", Icon: Puzzle, from: "plus" },
  { key: "nutriExtra", Icon: Swords, from: "plus" },
  { key: "nutriLabel", Icon: ScanText, from: "plus" },
  { key: "shopping", Icon: ShoppingBasket, from: "plus" },
  { key: "photos", Icon: Camera, from: "plus" },
  { key: "coachFinder", Icon: UserSearch, from: "premium" },
] as const;

/** Zyklusbasiertes Training erst bewerben, wenn der globale Schalter (nach Rechtsprüfung) an ist. */
export const withCycleFeature = <T extends { key: string }>(list: readonly T[], cycleOn: boolean): T[] =>
  list.filter((f) => cycleOn || f.key !== "cycleSync");
/** Gleiches für Video-IDs (`coach-cycleSync`, `self-cycleSync`). */
export const withCycleVideo = (ids: readonly string[], cycleOn: boolean): string[] => ids.filter((id) => cycleOn || !id.endsWith("-cycleSync"));
