import "server-only";
import { createServiceClient } from "@/lib/supabase/server";
import { sendOutbox } from "@/server/email";
import { sendPushOutbox } from "@/server/push";

/**
 * Zentraler Systemjob (alle 5–15 Minuten per Cron aufrufen):
 * Check-ins erzeugen, Vertragslebenszyklus, Automatisierungen einreihen und ausführen, E-Mails und Push-Benachrichtigungen versenden.
 * Jeder Schritt ist idempotent; Fehler eines Schritts brechen die übrigen nicht ab.
 */
export async function runScheduledJobs() {
  const db = createServiceClient();
  const result: Record<string, unknown> = {};
  const step = async (name: string, fn: () => Promise<unknown>) => {
    try { result[name] = await fn(); } catch { result[name] = "error"; }
  };
  await step("checkins", async () => (await db.rpc("generate_due_checkins")).error ? "error" : "ok");
  await step("contracts", async () => (await db.rpc("process_contract_lifecycle")).error ? "error" : "ok");
  await step("enqueued", async () => { const r = await db.rpc("enqueue_automation_runs"); return r.error ? "error" : r.data; });
  await step("automations", async () => { const r = await db.rpc("process_automation_runs", { p_limit: 500 }); return r.error ? "error" : r.data; });
  await step("emails", () => sendOutbox(50));
  await step("push", () => sendPushOutbox(200));
  // Für den Systemstatus im Super-Admin-Bereich (nur Zeitpunkt und Schrittstatus, keine Inhalte)
  await db.from("system_settings").upsert({ key: "jobs.last_run", value: { at: new Date().toISOString(), result } as never });
  return result;
}
