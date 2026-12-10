/** Übersetzt DB-Fehler der Tarif-Limits in Meldungsschlüssel (oder null). */
export function planLimitError(message?: string | null): "billing.errors.limitClients" | "billing.errors.limitStaff" | "billing.errors.limitStorage" | "billing.errors.limitVideo" | null {
  if (!message) return null;
  if (message.includes("plan_limit_clients")) return "billing.errors.limitClients";
  if (message.includes("plan_limit_staff")) return "billing.errors.limitStaff";
  if (message.includes("plan_limit_video")) return "billing.errors.limitVideo";
  if (message.includes("plan_limit_storage")) return "billing.errors.limitStorage";
  return null;
}
