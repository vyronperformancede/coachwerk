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
