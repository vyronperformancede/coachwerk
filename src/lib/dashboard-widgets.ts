/** Widgets des Coach-Dashboards (Reihenfolge = Standard). Sichtbarkeit zusätzlich nach Rechten. */
export const STAT_WIDGETS = [
  "active", "newClients", "inactive", "expiring", "openCheckins", "overdueCheckins", "reviewCheckins", "unread",
  "openTasks", "overdueTasks", "followUps", "sessionsToday", "sessions", "revenue", "openPayments", "failedPayments", "cancellations",
] as const;
export const PANEL_WIDGETS = ["todayList", "revenueCockpit", "churnRadar", "appointments", "recentClients", "upcomingEnds"] as const;
export const ALL_WIDGETS = [...STAT_WIDGETS, ...PANEL_WIDGETS] as const;
export type WidgetKey = (typeof ALL_WIDGETS)[number];
export const PERIODS = [7, 30, 90, 365] as const;

/** Gespeicherte Auswahl bereinigen; null = Standard (alle in Standardreihenfolge). */
export function resolveWidgets(saved: string[] | null | undefined): WidgetKey[] {
  if (!saved) return [...ALL_WIDGETS];
  const known = new Set<string>(ALL_WIDGETS);
  return Array.from(new Set(saved.filter((k) => known.has(k)))) as WidgetKey[];
}
