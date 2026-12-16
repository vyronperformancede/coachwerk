import { Camera, ShoppingBasket, ScanText, Footprints, Repeat, ScanEye, Dumbbell, LineChart, ListTodo, Medal, Salad, Smile, Sparkles, Timer, TimerReset, UserSearch } from "lucide-react";

/** Funktionen für Selbst-Tracker, jeweils mit dem kleinsten Nutzer-Abo, das sie enthält (siehe Preisseite). */
export const SELF_FEATURES = [
  { key: "training", Icon: Dumbbell, from: "basic" },
  { key: "trainingTools", Icon: TimerReset, from: "basic" },
  { key: "running", Icon: Footprints, from: "basic" },
  { key: "circuits", Icon: Repeat, from: "basic" },
  { key: "formCheck", Icon: ScanEye, from: "basic" },
  { key: "progress", Icon: LineChart, from: "basic" },
  { key: "habits", Icon: ListTodo, from: "basic" },
  { key: "achievements", Icon: Medal, from: "basic" },
  { key: "yearReview", Icon: Sparkles, from: "basic" },
  { key: "dailyCheck", Icon: Smile, from: "basic" },
  { key: "nutrition", Icon: Salad, from: "plus" },
  { key: "mealPhotos", Icon: Camera, from: "plus" },
  { key: "menuScan", Icon: ScanText, from: "plus" },
  { key: "nutritionGoals", Icon: Timer, from: "plus" },
  { key: "shopping", Icon: ShoppingBasket, from: "plus" },
  { key: "photos", Icon: Camera, from: "plus" },
  { key: "coachFinder", Icon: UserSearch, from: "premium" },
] as const;
