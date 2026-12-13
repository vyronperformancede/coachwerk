/** Auslöser, Konfiguration und Aktionen der Automatisierungen (gemeinsam für UI und Server). */
export const TRIGGERS = [
  "client_joined", "invitation_pending", "checkin_due", "checkin_overdue", "plan_assigned", "plan_starts",
  "contract_ending", "appointment_upcoming", "payment_failed", "coaching_completed", "client_inactive",
  "client_birthday", "coaching_anniversary",
] as const;
export type Trigger = (typeof TRIGGERS)[number];

export const ACTION_TYPES = ["notify_coach", "notify_client", "message_client", "email_client", "create_task", "request_testimonial"] as const;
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

// ---------------------------------------------------------------------------
// Automatisierungen v2: Ablauf-Editor (Schritte, Wartezeiten, Bedingungen)
// ---------------------------------------------------------------------------
export const STEP_TYPES = [...ACTION_TYPES, "wait"] as const;
export type StepType = (typeof STEP_TYPES)[number];
export const CONDITION_KINDS = ["has_account", "client_status", "client_tag", "client_group", "active_contract"] as const;
export type ConditionKind = (typeof CONDITION_KINDS)[number];
export const CLIENT_STATUSES = ["prospect", "invited", "onboarding", "active", "paused", "cancelled", "completed", "archived"] as const;
export const MAX_STEPS = 12;
export const MAX_CONDITIONS = 5;

export interface Condition { kind: ConditionKind; value: string; negate?: boolean }
export interface FlowStep { type: StepType; template?: string; title?: string; dueDays?: number; hours?: number; when?: Condition; enabled?: boolean }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Prüft eine Bedingung (Gruppen-IDs werden zusätzlich in der Datenbank gegen die Organisation geprüft). */
export function validCondition(c: unknown): c is Condition {
  if (!c || typeof c !== "object") return false;
  const { kind, value, negate } = c as Record<string, unknown>;
  if (typeof value !== "string" || value.length > 60) return false;
  if (negate !== undefined && typeof negate !== "boolean") return false;
  switch (kind) {
    case "has_account": case "active_contract": return value === "true" || value === "false";
    case "client_status": return (CLIENT_STATUSES as readonly string[]).includes(value);
    case "client_tag": return value.trim().length >= 1;
    case "client_group": return UUID.test(value);
    default: return false;
  }
}

function cleanCondition(c: Condition): Condition {
  const out: Condition = { kind: c.kind, value: c.kind === "client_tag" ? c.value.trim() : c.value };
  if (c.negate) out.negate = true;
  return out;
}

/** JSON aus dem Editor → bereinigte Schritte und Bedingungen; null bei ungültigen Eingaben. */
export function parseFlow(stepsJson: string, conditionsJson: string): { steps: FlowStep[]; conditions: Condition[] } | null {
  let rawSteps: unknown; let rawConds: unknown;
  try { rawSteps = JSON.parse(stepsJson); rawConds = JSON.parse(conditionsJson || "[]"); } catch { return null; }
  if (!Array.isArray(rawSteps) || !Array.isArray(rawConds) || rawSteps.length < 1 || rawSteps.length > MAX_STEPS || rawConds.length > MAX_CONDITIONS) return null;
  const conditions: Condition[] = [];
  for (const c of rawConds) { if (!validCondition(c)) return null; conditions.push(cleanCondition(c)); }
  const steps: FlowStep[] = [];
  for (const s of rawSteps) {
    if (!s || typeof s !== "object") return null;
    const r = s as Record<string, unknown>;
    const type = r.type as StepType;
    if (!(STEP_TYPES as readonly string[]).includes(type)) return null;
    const step: FlowStep = { type };
    if (type === "message_client" || type === "email_client") {
      const template = typeof r.template === "string" ? r.template.trim() : "";
      if (!template || template.length > 2000) return null;
      step.template = template;
    } else if (type === "create_task") {
      const title = typeof r.title === "string" ? r.title.trim() : "";
      const dueDays = Number(r.dueDays ?? 0);
      if (!title || title.length > 200 || !Number.isInteger(dueDays) || dueDays < 0 || dueDays > 60) return null;
      step.title = title; step.dueDays = dueDays;
    } else if (type === "wait") {
      const hours = Number(r.hours);
      if (!Number.isInteger(hours) || hours < 1 || hours > 1440) return null;
      step.hours = hours;
    }
    if (r.when !== undefined && r.when !== null) {
      if (type === "wait" || !validCondition(r.when)) return null;
      step.when = cleanCondition(r.when);
    }
    steps.push(step);
  }
  if (!steps.some((s) => s.type !== "wait")) return null;
  return { steps, conditions };
}

/** Wartezeit in Stunden → Anzeige als Tage oder Stunden. */
export function splitWait(hours: number): { amount: number; unit: "hours" | "days" } {
  return hours % 24 === 0 ? { amount: hours / 24, unit: "days" } : { amount: hours, unit: "hours" };
}
