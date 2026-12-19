import "server-only";
import { queueMonthlyNewsletter } from "@/server/newsletter";
import { sendDeviceAlerts } from "@/server/device-alerts";
import { createServiceClient } from "@/lib/supabase/server";
import { sendOutbox } from "@/server/email";
import { sendPushOutbox } from "@/server/push";
import { deliverWebhooks } from "@/server/webhooks";
import { processCoachingBilling } from "@/server/coaching-billing";
import { resumeDuePauses } from "@/server/subscription-pause";
import { processReferralRewards, sendTrialReminders } from "@/server/growth";
import { notifyWeekRecaps } from "@/server/week-recap-notify";
import { notifyMoveSnacks } from "@/server/move-snacks";
import { sendAdminWeeklyReport } from "@/server/admin-insights";
import { runSystemWatch } from "@/server/system-watch";
import { sendPrivacyDeadlineNotices } from "@/server/privacy-deadlines";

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
  // Bezahlte Termine: nicht bezahlte Reservierungen (35 Minuten) freigeben, offene Forderung stornieren
  await step("unpaidAppointments", async () => { const r = await db.rpc("release_unpaid_appointments", { p_limit: 200 }); return r.error ? "error" : r.data; });
  await step("contracts", async () => (await db.rpc("process_contract_lifecycle")).error ? "error" : "ok");
  await step("reportDrafts", async () => { const r = await db.rpc("generate_report_drafts"); return r.error ? "error" : r.data; });
  await step("enqueued", async () => { const r = await db.rpc("enqueue_automation_runs"); return r.error ? "error" : r.data; });
  await step("automations", async () => { const r = await db.rpc("process_automation_runs", { p_limit: 500 }); return r.error ? "error" : r.data; });
  await step("broadcasts", async () => { const r = await db.rpc("process_due_broadcasts", { p_limit: 20 }); return r.error ? "error" : r.data; });
  await step("nutritionTargets", async () => { const r = await db.rpc("generate_nutrition_target_suggestions", { p_limit: 500 }); return r.error ? "error" : r.data; });
  // Bewertungs-Anfrage beim Meilenstein und Zufriedenheits-Puls (je Organisation eingeschaltet)
  await step("coachFeedback", async () => { const r = await db.rpc("process_coach_feedback", { p_limit: 300 }); return r.error ? "error" : r.data; });
  await step("challenges", async () => { const r = await db.rpc("process_challenges"); return r.error ? "error" : r.data; });
  // Wochen-Liga: montags Vorwoche werten (idempotent über league_weeks)
  await step("leagues", async () => { const r = await db.rpc("process_leagues"); return r.error ? "error" : r.data; });
  await step("substitutions", async () => { const r = await db.rpc("process_substitutions"); return r.error ? "error" : r.data; });
  await step("importPurge", async () => { const r = await db.rpc("purge_import_jobs"); return r.error ? "error" : r.data; });
  await step("webhooks", () => deliverWebhooks(100));
  await step("coachingBilling", () => processCoachingBilling(20));
  await step("resumePauses", () => resumeDuePauses(20));
  await step("apiPurge", async () => { const r = await db.rpc("purge_api_data"); return r.error ? "error" : r.data; });
  await step("courseExpiry", async () => { const r = await db.rpc("expire_course_enrollments"); return r.error ? "error" : r.data; });
  await step("trialReminders", () => sendTrialReminders(100));
  await step("referralRewards", () => processReferralRewards(20));
  await step("weekRecaps", () => notifyWeekRecaps());
  await step("moveSnacks", () => notifyMoveSnacks());
  // Wochenbericht für Super-Admins (montags ab 7 Uhr deutscher Zeit, Kennzahlen ohne Kundennamen)
  await step("adminWeeklyReport", () => sendAdminWeeklyReport());
  await step("privacyDeadlines", () => sendPrivacyDeadlineNotices());
  await step("systemWatch", () => runSystemWatch());
  await step("newsletter", () => queueMonthlyNewsletter());
  await step("deviceAlerts", () => sendDeviceAlerts());
  await step("emails", () => sendOutbox(50));
  await step("push", () => sendPushOutbox(200));
  await step("retention", async () => { const r = await db.rpc("run_retention"); return r.error ? "error" : r.data; });
  await step("supportRetention", async () => { const r = await db.rpc("run_retention_support"); return r.error ? "error" : r.data; });
  await step("staleFiles", async () => {
    // Nie fertiggestellte Uploads: Metadaten löschen und Speicherobjekte entfernen
    const { data, error } = await db.rpc("claim_stale_pending_files", { p_limit: 500 });
    if (error) return "error";
    const byBucket = new Map<string, string[]>();
    for (const f of data ?? []) byBucket.set(f.bucket, [...(byBucket.get(f.bucket) ?? []), f.path]);
    for (const [bucket, paths] of byBucket) for (let i = 0; i < paths.length; i += 100) await db.storage.from(bucket).remove(paths.slice(i, i + 100));
    return (data ?? []).length;
  });
  await step("communityMedia", async () => {
    // Medien gelöschter Beiträge und nie veröffentlichte Uploads entfernen
    const { data, error } = await db.rpc("claim_stale_community_media", { p_limit: 500 });
    if (error) return "error";
    const paths = (data ?? []).map((m) => m.path);
    for (let i = 0; i < paths.length; i += 100) await db.storage.from("community-media").remove(paths.slice(i, i + 100));
    return paths.length;
  });
  await step("exerciseVideos", async () => {
    // Abgebrochene Uploads eigener Übungsvideos entfernen
    const { data, error } = await db.rpc("claim_stale_exercise_videos", { p_limit: 500 });
    if (error) return "error";
    const paths = (data ?? []).map((m) => m.path).filter((p): p is string => !!p);
    for (let i = 0; i < paths.length; i += 100) await db.storage.from("exercise-videos").remove(paths.slice(i, i + 100));
    return paths.length;
  });
  await step("supportAttachments", async () => {
    // Anhänge gelöschter Support-Tickets und abgebrochene Uploads entfernen
    const { data, error } = await db.rpc("claim_stale_support_attachments", { p_limit: 500 });
    if (error) return "error";
    const paths = (data ?? []).map((a) => a.path);
    for (let i = 0; i < paths.length; i += 100) await db.storage.from("support-files").remove(paths.slice(i, i + 100));
    return paths.length;
  });
  // Für den Systemstatus im Super-Admin-Bereich (nur Zeitpunkt und Schrittstatus, keine Inhalte)
  await db.from("system_settings").upsert({ key: "jobs.last_run", value: { at: new Date().toISOString(), result } as never });
  return result;
}
