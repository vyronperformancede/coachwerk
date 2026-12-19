import { nativePlugin } from "@/lib/native/bridge";

/**
 * Eigenes Plugin der iPhone-App („A1Native“, mobile/ios/App/App/Native/A1NativePlugin.swift).
 * Ältere App-Versionen kennen es nicht: dann liefert `a1()` null und alles hier tut nichts.
 */
export interface A1Info { version: number; widgets: boolean; liveActivities: boolean; speech: boolean; backgroundHealth: boolean; scanner?: boolean; gym?: boolean; widgetActions?: boolean; widgetOwner?: string | null }
export interface TimerActivity { kind: "rest" | "interval" | "fasting" | "workout"; title: string; label: string; endsAt?: number; startedAt?: number; paused?: boolean }

type A1 = {
  info(): Promise<A1Info>;
  setWidgetData(o: { data: WidgetData }): Promise<void>;
  clearWidgetData(): Promise<void>;
  /** Persönlicher Widget-Schlüssel für Knöpfe im Widget (Wasser, Gewohnheiten); `owner` = Kunden-ID, zu der er gehört. */
  setWidgetToken(o: { token: string; owner: string }): Promise<void>;
  startActivity(o: TimerActivity): Promise<{ id: string | null }>;
  updateActivity(o: Partial<TimerActivity> & { id?: string }): Promise<void>;
  endActivity(o: { id?: string; kind?: TimerActivity["kind"] }): Promise<void>;
  speak(o: { text: string; lang?: string }): Promise<void>;
  /** Nativer Strichcode-Scanner (VisionKit). Wirft „unsupported“ auf Geräten ohne Live-Text-Kamera. */
  scanBarcode(o: { symbologies?: ("ean13" | "ean8" | "upce" | "qr")[] }): Promise<{ code?: string; cancelled?: boolean }>;
  /** Studio-Erinnerung: Ort merken (aktueller Standort) und beim Ankommen eine Mitteilung zeigen. */
  setGymReminder(o: { title: string; body: string; radius?: number }): Promise<{ ok: boolean; reason?: "denied" | "unavailable" }>;
  clearGymReminder(): Promise<void>;
  gymReminderStatus(): Promise<{ enabled: boolean }>;
  haptic(o: { style?: "light" | "medium" | "heavy" | "success" }): Promise<void>;
  setBackgroundSync(o: { token: string }): Promise<void>;
  clearBackgroundSync(): Promise<void>;
  backgroundSyncStatus(): Promise<{ enabled: boolean; lastUpload: number | null }>;
};

/** Daten für Home- und Sperrbildschirm-Widgets sowie die Siri-Frage „Wie viele Kalorien habe ich noch?“. */
export interface WidgetData {
  v: 1;
  updated: number;
  /** Heutiges Datum (Organisations-Zeitzone), für Widget-Knöpfe */
  date?: string;
  owner?: string;
  kcalLeft: number | null;
  kcalTarget: number | null;
  proteinLeft: number | null;
  training: string | null;
  /** z. B. „6 Übungen“ */
  trainingDetail?: string | null;
  recovery: "green" | "yellow" | "red" | null;
  habitsDone: number | null;
  habitsTotal: number | null;
  /** Makros [gegessen, Ziel] in g (Ziel null = keins) */
  macros?: { p: [number, number | null]; c: [number, number | null]; f: [number, number | null] } | null;
  water?: { ml: number; target: number | null } | null;
  /** Schlaf (Minuten), Ruhepuls, HRV von heute */
  recoveryDetail?: { sleep: number | null; rhr: number | null; hrv: number | null } | null;
  /** Laufendes Fasten: Start (ms) und Ziel in Stunden */
  fasting?: { start: number; hours: number } | null;
  /** Letztes Gewicht und Änderung gegenüber etwa einer Woche davor */
  weight?: { kg: number; delta: number | null } | null;
  /** Heute fällige Gewohnheiten (höchstens 6) */
  habits?: { id: string; t: string; done: boolean }[] | null;
  labels: Record<string, string>;
}

export const a1 = () => nativePlugin<A1>("A1Native");

/** Fehler der App (z. B. abgelehnte Erlaubnis) sollen die Seite nie stören. */
export async function a1Safe<T>(fn: (p: A1) => Promise<T>): Promise<T | null> {
  const p = a1();
  if (!p) return null;
  try { return await fn(p); } catch { return null; }
}
