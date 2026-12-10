/** Auslöser, Konfiguration und Aktionen der Automatisierungen (gemeinsam für UI und Server). */
export const TRIGGERS = [
  "client_joined", "invitation_pending", "checkin_due", "checkin_overdue", "plan_assigned", "plan_starts",
  "contract_ending", "appointment_upcoming", "payment_failed", "coaching_completed", "client_inactive",
] as const;
export type Trigger = (typeof TRIGGERS)[number];

export const ACTION_TYPES = ["notify_coach", "notify_client", "message_client", "email_client", "create_task"] as const;
export type ActionType = (typeof ACTION_TYPES)[number];

export interface AutomationAction { type: ActionType; template?: string; title?: string; dueDays?: number; enabled?: boolean }

/** Welche Zahl je Auslöser konfigurierbar ist. */
export const CONFIG_FIELD: Partial<Record<Trigger, { key: "days" | "hours"; min: number; max: number; default: number }>> = {
  invitation_pending: { key: "days", min: 1, max: 30, default: 3 },
  checkin_overdue: { key: "days", min: 0, max: 30, default: 1 },
  contract_ending: { key: "days", min: 1, max: 120, default: 14 },
  appointment_upcoming: { key: "hours", min: 1, max: 168, default: 24 },
  client_inactive: { key: "days", min: 2, max: 120, default: 7 },
};

/** Formularfelder → Aktionen (nur bekannte Typen, Längen begrenzt). */
export function parseActions(get: (k: string) => string | null): AutomationAction[] | null {
  const out: AutomationAction[] = [];
  for (const type of ACTION_TYPES) {
    if (get(`act_${type}`) !== "on") continue;
    if (type === "message_client" || type === "email_client") {
      const template = (get(`template_${type}`) ?? "").trim();
      if (!template || template.length > 2000) return null;
      out.push({ type, template });
    } else if (type === "create_task") {
      const title = (get("task_title") ?? "").trim();
      const dueDays = Number(get("task_due") ?? "0");
      if (!title || title.length > 200 || !Number.isInteger(dueDays) || dueDays < 0 || dueDays > 60) return null;
      out.push({ type, title, dueDays });
    } else out.push({ type });
  }
  return out.length ? out : null;
}
