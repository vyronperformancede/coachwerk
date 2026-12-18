/** M18 Erhaltungsplan zum Abschluss: einfache Richtwerte aus den Daten der Betreuung. Keine medizinische Empfehlung. */
export interface MaintenanceInput {
  weightFirst: number | null;
  weightLast: number | null;
  avgKcal: number | null;
  perWeek: number;
  avgProteinG: number | null;
}

export function maintenancePlan(i: MaintenanceInput) {
  const weight = i.weightLast ?? i.weightFirst;
  const change = i.weightFirst != null && i.weightLast != null ? Math.round((i.weightLast - i.weightFirst) * 10) / 10 : null;
  // Nach einer Abnehmphase leicht mehr essen, nach Aufbau leicht weniger; sonst Durchschnitt halten
  let kcal: number | null = null;
  if (i.avgKcal) kcal = i.avgKcal + (change != null && change <= -1 ? 150 : change != null && change >= 1 ? -100 : 0);
  else if (weight) kcal = weight * 31;
  kcal = kcal != null ? Math.round(kcal / 50) * 50 : null;
  const proteinG = weight ? Math.round(weight * 1.6 / 5) * 5 : i.avgProteinG ? Math.round(i.avgProteinG / 5) * 5 : null;
  const sessions = Math.min(5, Math.max(2, Math.round(i.perWeek * 0.75)));
  // Wiege-Korridor: +-1,5 kg um das Endgewicht
  const corridor = weight ? { from: Math.round((weight - 1.5) * 10) / 10, to: Math.round((weight + 1.5) * 10) / 10 } : null;
  return { change, kcal, proteinG, sessions, corridor };
}
