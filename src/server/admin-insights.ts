import "server-only";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { createTranslator } from "@/i18n/translate";
import { messagesFor } from "@/i18n/dictionaries";
import { toLocale, type Locale } from "@/i18n/config";
import { formatDate, formatMoney, formatNumber } from "@/i18n/format";
import { publicEnv } from "@/lib/env";
import { brand } from "@/config/brand";
import {
  smallBusinessAlert, smallBusinessStatus, weeklyReportDue,
  type SmallBusinessSettings, type WeeklySnapshot,
} from "@/lib/admin-insights";

export interface RevenueOverview {
  year: number; mrrCents: number; mrrCoachCents: number; mrrSelfCents: number; payingCoaches: number; payingSelf: number;
  manualGrants: number; trialing: number; paidThisYearCents: number; paidLastYearCents: number;
  history: { month: string; paidCents: number }[];
  recent: { month: string; newCoaches: number; newSelf: number; churnCoaches: number; churnSelf: number }[];
  prices: Record<string, number | null>;
  smallBusiness: SmallBusinessSettings;
}
export interface FunnelRow { source: string; registered: number; active: number; paid: number; paying: number; coaches: number; self: number }
export interface OrgCostRow {
  id: string; name: string; kind: "coach" | "personal"; plan: string | null; status: string | null; manualGrant: boolean | null;
  mrrCents: number | null; calls: Record<string, number>; aiCalls: number; activeClients: number; storageBytes: number;
}
export interface TrialRow {
  id: string; name: string; kind: "coach" | "personal"; trialEnd: string; ownerName: string | null; ownerEmail: string | null;
  autoReminderAt: string | null; manualReminderAt: string | null; activity: number;
}
export interface PaymentRow {
  id: string; name: string; kind: "coach" | "personal"; status: string; plan: string | null; ownerName: string | null; ownerEmail: string | null;
  openCents: number | null; since: string | null; manualReminderAt: string | null;
}
export interface FeatureUsage {
  activeOrgs: number; activeCoachOrgs: number; activeSelfOrgs: number;
  modules: { module: string; orgs: number; coachOrgs: number; selfOrgs: number; events: number }[];
}

type InsightRpc = "admin_revenue_overview" | "admin_funnel" | "admin_org_costs" | "admin_action_list" | "admin_feature_usage";

/** Die RPCs liefern JSON; die Form ist über die Schnittstellen oben festgelegt. */
async function rpc<T>(name: InsightRpc, args?: Record<string, unknown>): Promise<T> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(name, args as never);
  if (error) throw new Error(`${name}_failed`);
  return data as T;
}

export const loadRevenueOverview = () => rpc<RevenueOverview>("admin_revenue_overview");
export const loadFunnel = (days: number, kind: "coach" | "personal" | null) => rpc<FunnelRow[]>("admin_funnel", { p_days: days, p_kind: kind });
export const loadOrgCosts = (days: number) => rpc<OrgCostRow[]>("admin_org_costs", { p_days: days });
export const loadActionList = () => rpc<{ trials: TrialRow[]; payments: PaymentRow[] }>("admin_action_list");
export const loadFeatureUsage = (days: number) => rpc<FeatureUsage>("admin_feature_usage", { p_days: days });

export interface PlatformCosts { hostingMonthlyCents: number }
export const DEFAULT_HOSTING_CENTS = 6000;

export async function loadAdminSettings() {
  const supabase = await createClient();
  const { data } = await supabase.from("system_settings").select("key, value").in("key", ["costs.platform", "admin.weekly_report"]);
  const get = (k: string) => (data ?? []).find((r) => r.key === k)?.value as Record<string, unknown> | undefined;
  const costs = get("costs.platform");
  const report = get("admin.weekly_report");
  return {
    hostingMonthlyCents: typeof costs?.hostingMonthlyCents === "number" ? costs.hostingMonthlyCents : DEFAULT_HOSTING_CENTS,
    weeklyReport: { enabled: report?.enabled !== false, lastSent: typeof report?.lastSent === "string" ? report.lastSent : null },
  };
}

// ---------------------------------------------------------------------------
// Wochenbericht
// ---------------------------------------------------------------------------
export function weeklyReportBody(locale: Locale, s: WeeklySnapshot, today: Date): { subject: string; body: string; subjectParams: Record<string, string> } {
  const t = createTranslator(messagesFor(locale));
  const money = (c: number) => formatMoney(c, locale, "EUR", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  const n = (v: number) => formatNumber(v, locale);
  const sb = smallBusinessStatus(s.paidThisYearCents, s.mrrCents, s.smallBusiness ?? {}, today);
  const alert = smallBusinessAlert(sb);
  const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const year = today.getUTCFullYear();
  const lines = [
    t("emails.report.intro", { product: brand.productName }),
    "",
    `• ${t("emails.report.mrr", { amount: money(s.mrrCents) })}`,
    `• ${t("emails.report.paying", { coaches: n(s.payingCoaches), self: n(s.payingSelf) })}`,
    `• ${t("emails.report.signups", { coaches: n(s.newCoaches7), self: n(s.newSelf7) })}`,
    `• ${t("emails.report.newPaying", { count: n(s.newPaying7) })}`,
    `• ${t("emails.report.canceled", { count: n(s.canceled7) })}`,
    `• ${t("emails.report.paid", { amount: money(s.paid7Cents) })}`,
    `• ${t("emails.report.year", { year, amount: money(sb.totalThisYearCents) })}`,
    `• ${t("emails.report.trials", { count: n(s.trialsEnding7) })}`,
    `• ${t("emails.report.problems", { count: n(s.paymentProblems) })}`,
    `• ${t("emails.report.errors", { count: n(s.errors7) })}`,
    `• ${t("emails.report.tickets", { count: n(s.openTickets) })}`,
    "",
    alert === "over" ? t("emails.report.sbOver")
      : alert === "warn" ? t("emails.report.sbWarn", { pct: formatNumber(sb.pctOfPriorLimit, locale, 1), amount: money(sb.projectedYearCents) })
        : t("emails.report.sbOk", { pct: formatNumber(sb.pctOfPriorLimit, locale, 1) }),
    "",
    t("emails.report.outro", { link: `${site}/admin/umsatz` }),
  ];
  const date = formatDate(today, locale);
  return { subject: t("emails.report.subject", { date }), body: lines.join("\n"), subjectParams: { date } };
}

type ServiceDb = ReturnType<typeof createServiceClient>;

async function snapshot(db: ServiceDb): Promise<WeeklySnapshot> {
  const { data, error } = await db.rpc("admin_weekly_snapshot");
  if (error || !data) throw new Error("weekly_snapshot");
  return data as unknown as WeeklySnapshot;
}

/** Reiht den Bericht für die angegebenen Empfänger ein (Sprache je Profil). */
async function queueReport(db: ServiceDb, userIds: string[], now: Date) {
  if (!userIds.length) return 0;
  const s = await snapshot(db);
  const { data: profiles } = await db.from("profiles").select("id, locale").in("id", userIds);
  let queued = 0;
  for (const id of userIds) {
    const locale = toLocale(profiles?.find((p) => p.id === id)?.locale);
    const { body, subjectParams } = weeklyReportBody(locale, s, now);
    const { error } = await db.from("email_outbox").insert({ to_user_id: id, locale, subject_key: "emails.report.subject", subject_params: subjectParams, body });
    if (!error) queued++;
  }
  return queued;
}

/** Systemjob: montags ab 7 Uhr (deutsche Zeit) einmal an alle Super-Admins, sofern nicht abgeschaltet. */
export async function sendAdminWeeklyReport(now = new Date()) {
  const db = createServiceClient();
  const { data: setting } = await db.from("system_settings").select("value").eq("key", "admin.weekly_report").maybeSingle();
  const value = (setting?.value ?? {}) as { enabled?: boolean; lastSent?: string };
  if (value.enabled === false) return "disabled";
  const due = weeklyReportDue(now, value.lastSent);
  if (!due) return "not_due";
  // Erst markieren, dann versenden: verhindert doppelte Berichte bei parallelen Läufen
  const { error } = await db.from("system_settings").upsert({ key: "admin.weekly_report", value: { ...value, enabled: value.enabled ?? true, lastSent: due } });
  if (error) return "error";
  const { data: admins } = await db.from("platform_admins").select("user_id");
  return { queued: await queueReport(db, (admins ?? []).map((a) => a.user_id), now) };
}

/** Testbericht sofort an einen Super-Admin (nach Prüfung im Aufrufer). */
export async function sendAdminReportTo(userId: string) {
  return queueReport(createServiceClient(), [userId], new Date());
}
