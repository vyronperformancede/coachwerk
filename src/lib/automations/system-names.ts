/**
 * Deutsche Standardnamen der System-Automatisierungen (so legt `private.seed_automations` sie an).
 * Solange ein Coach den Namen nicht ändert, zeigt die Oberfläche die Übersetzung aus
 * `automations.systemNames.<trigger>` – geänderte Namen bleiben, wie der Coach sie geschrieben hat.
 */
export const SYSTEM_AUTOMATION_NAMES: Record<string, string> = {
  client_joined: "Willkommen nach Registrierung",
  invitation_pending: "Einladung nicht angenommen",
  checkin_due: "Check-in fällig: Erinnerung",
  checkin_overdue: "Check-in überfällig: Coach informieren",
  plan_assigned: "Neuer Trainingsplan verfügbar",
  plan_starts: "Trainingsplan beginnt",
  contract_ending: "Vertrag läuft aus",
  appointment_upcoming: "Termin-Erinnerung",
  payment_failed: "Zahlung fehlgeschlagen",
  coaching_completed: "Coaching abgeschlossen: Feedback",
  client_inactive: "Kunde länger inaktiv",
  client_birthday: "Geburtstagsgruß",
  coaching_anniversary: "Coaching-Jubiläum",
};

/** Anzeigename: übersetzter Standardname, sonst der gespeicherte Name. */
export function automationDisplayName(
  a: { name: string; trigger: string; is_system?: boolean | null },
  t: (key: never) => string,
): string {
  if (!a.is_system || SYSTEM_AUTOMATION_NAMES[a.trigger] !== a.name) return a.name;
  return t(`automations.systemNames.${a.trigger}` as never);
}
