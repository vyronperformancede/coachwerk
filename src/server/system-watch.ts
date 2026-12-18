import "server-only";
import { createServiceClient } from "@/lib/supabase/server";
import { createTranslator, type MessageKey } from "@/i18n/translate";
import { messagesFor } from "@/i18n/dictionaries";
import { toLocale } from "@/i18n/config";
import { publicEnv } from "@/lib/env";
import { brand } from "@/config/brand";
import { checkHealth } from "@/server/health";
import { evaluateWatch, planIncidents, type Finding, type WatchMetrics } from "@/lib/admin-ops/system-watch";

type ServiceDb = ReturnType<typeof createServiceClient>;

/** E-Mail an alle Super-Admins (Sprache je Profil); Inhalt nur Bereich und Zahlen. */
async function mailAdmins(db: ServiceDb, kind: "down" | "up", items: { key: string; detail?: Record<string, number> }[]) {
  if (!items.length) return 0;
  const { data: admins } = await db.from("platform_admins").select("user_id");
  const ids = (admins ?? []).map((a) => a.user_id);
  if (!ids.length) return 0;
  const { data: profiles } = await db.from("profiles").select("id, locale").in("id", ids);
  const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  let queued = 0;
  for (const id of ids) {
    const locale = toLocale(profiles?.find((p) => p.id === id)?.locale);
    const t = createTranslator(messagesFor(locale));
    const lines = items.map((i) => `• ${t(`emails.watch.checks.${i.key}` as MessageKey)}${i.detail && Object.keys(i.detail).length
      ? ` (${Object.entries(i.detail).map(([k, v]) => `${t(`emails.watch.detail.${k}` as MessageKey)}: ${v}`).join(", ")})` : ""}`);
    const body = [
      t(kind === "down" ? "emails.watch.down.intro" : "emails.watch.up.intro", { product: brand.productName }),
      "",
      ...lines,
      "",
      t("emails.watch.outro", { link: `${site}/admin/system` }),
    ].join("\n");
    const { error } = await db.from("email_outbox").insert({
      to_user_id: id, locale, subject_key: kind === "down" ? "emails.watch.down.subject" : "emails.watch.up.subject", body,
    });
    if (!error) queued++;
  }
  return queued;
}

/**
 * Systemwächter (Teil des Systemjobs): prüft Datenbank, Anmeldung, Jobs, E-Mail-Versand, Automatisierungen und Fehlerrate.
 * Neue Störungen und Behebungen gehen per E-Mail an die Super-Admins; Verlauf in system_incidents.
 */
export async function runSystemWatch(now = new Date()) {
  const db = createServiceClient();
  const [{ data: m, error }, health, { data: open }] = await Promise.all([
    db.rpc("system_watch_metrics"),
    checkHealth(),
    db.from("system_incidents").select("id, check_key, severity").is("resolved_at", null),
  ]);
  if (error || !m) return "error";
  const findings = evaluateWatch({
    metrics: m as unknown as WatchMetrics,
    health: { database: health.checks.database, auth: health.checks.auth },
    smtpConfigured: !!process.env.SMTP_HOST,
    now,
  });
  const plan = planIncidents(open ?? [], findings);
  const at = now.toISOString();
  const opened: Finding[] = [];
  for (const f of plan.open) {
    const { error: e } = await db.from("system_incidents").insert({
      check_key: f.key, severity: f.severity, is_public: f.isPublic, detail: f.detail, started_at: at, last_seen_at: at,
    });
    // Unique-Index verhindert doppelte offene Störungen bei parallelen Läufen
    if (!e) opened.push(f);
  }
  for (const k of plan.keep) {
    await db.from("system_incidents").update({
      last_seen_at: at, detail: k.finding.detail, ...(k.worse ? { severity: "down" } : {}),
    }).eq("id", k.id);
  }
  const resolved: string[] = [];
  for (const r of plan.resolve) {
    const { error: e } = await db.from("system_incidents").update({ resolved_at: at }).eq("id", r.id).is("resolved_at", null);
    if (!e) resolved.push(r.key);
  }
  const worse = plan.keep.filter((k) => k.worse).map((k) => k.finding);
  await mailAdmins(db, "down", [...opened, ...worse].map((f) => ({ key: f.key, detail: f.detail })));
  await mailAdmins(db, "up", resolved.map((key) => ({ key })));
  return { open: findings.length, opened: opened.length, resolved: resolved.length };
}
