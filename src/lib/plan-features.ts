/** Alle Funktionsschlüssel der Coach-Tarife (auch im Client nutzbar, z. B. im Tarif-Editor). */
export const FEATURES = ["core", "nutrition", "templates", "automations", "reports", "calendar", "crm", "analytics", "team", "branding", "finance", "payments", "custom_automations", "integrations", "lab_values", "cycle_tracking", "marketplace", "ai_assistant", "lab_ai", "menu_ai", "fridge_ai", "ai_chat_reply", "ai_plan_draft", "ai_voice_checkin"] as const;
export type Feature = (typeof FEATURES)[number];
/** Funktionsschlüssel der Nutzer-Tarife (Selbst-Tracker, persönlicher Bereich). */
export const CONSUMER_FEATURES = ["self_tracking", "nutrition", "progress_photos", "reports", "cycle_tracking", "coach_finder", "menu_ai", "fridge_ai"] as const;
export type ConsumerFeature = (typeof CONSUMER_FEATURES)[number];

/** Minimale Tarifangaben für die Zuordnung „Funktion → kleinster passender Tarif“. */
export interface PlanFeatureInfo { key: string; name: string; features: string[]; sort?: number | null }

/**
 * Kleinster (nach `sort`) öffentlich sichtbarer Tarif, der die Funktion enthält.
 * `null`, wenn kein buchbarer Tarif sie enthält (dann wird der Menüpunkt weiter ausgeblendet).
 */
export function requiredPlanFor(feature: string, plans: PlanFeatureInfo[]): { key: string; name: string } | null {
  const hit = [...plans].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)).find((p) => p.features.includes(feature));
  return hit ? { key: hit.key, name: hit.name } : null;
}

/** Optionale KI-Funktionen: auf Tarif-Seiten nur sichtbar, wenn mindestens ein Tarif sie enthält (sonst nur Schloss-Zeilen ohne Nutzen). */
export const OPTIONAL_FEATURES: readonly string[] = ["ai_assistant", "lab_ai", "menu_ai", "fridge_ai", "ai_chat_reply", "ai_plan_draft", "ai_voice_checkin"];
export function visibleFeatures<T extends string>(keys: readonly T[], plans: { features: string[] }[]): T[] {
  return keys.filter((f) => !OPTIONAL_FEATURES.includes(f) || plans.some((p) => p.features.includes(f)));
}
