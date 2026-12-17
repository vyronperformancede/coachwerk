"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireSuperAdmin } from "@/server/auth";
import { rateLimit } from "@/lib/rate-limit";
import { createTranslator } from "@/i18n/translate";
import { dictionaries } from "@/i18n/dictionaries";
import { locales } from "@/i18n/config";
import { formatDate } from "@/i18n/format";
import { publicEnv } from "@/lib/env";
import { brand } from "@/config/brand";
import { loadActionList, sendAdminReportTo } from "@/server/admin-insights";
import type { ActionState } from "@/lib/action-state";

/** Euro-Eingabe (Komma oder Punkt) → Cent; leer = null. */
const euro = z.preprocess((v) => {
  if (v === "" || v == null) return null;
  const n = Number(String(v).replace(/\s/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
}, z.number().int().min(0).max(10_000_000_000).nullable());

export async function saveSmallBusinessAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireSuperAdmin();
  const parsed = z.object({
    priorYearTotalCents: euro,
    otherRevenueThisYearCents: euro,
    warnPercent: z.coerce.number().int().min(10).max(100),
  }).safeParse({ priorYearTotalCents: form.get("prior"), otherRevenueThisYearCents: form.get("other"), warnPercent: form.get("warnPercent") ?? 80 });
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("system_settings").upsert({ key: "tax.small_business", value: { ...parsed.data, otherRevenueThisYearCents: parsed.data.otherRevenueThisYearCents ?? 0 } });
  if (error) return { error: "errors.generic" };
  revalidatePath("/admin/umsatz");
  revalidatePath("/admin");
  return { ok: true, message: "adminInsights.smallBusiness.saved" };
}

export async function saveCostSettingsAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireSuperAdmin();
  const parsed = z.object({ hostingMonthlyCents: euro.refine((v) => v !== null) }).safeParse({ hostingMonthlyCents: form.get("hosting") });
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("system_settings").upsert({ key: "costs.platform", value: { hostingMonthlyCents: parsed.data.hostingMonthlyCents } });
  if (error) return { error: "errors.generic" };
  revalidatePath("/admin/kosten");
  return { ok: true, message: "adminInsights.costs.saved" };
}

export async function saveWeeklyReportAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireSuperAdmin();
  const enabled = form.get("enabled") === "on";
  const supabase = await createClient();
  const { data } = await supabase.from("system_settings").select("value").eq("key", "admin.weekly_report").maybeSingle();
  const prev = (data?.value ?? {}) as Record<string, unknown>;
  const { error } = await supabase.from("system_settings").upsert({ key: "admin.weekly_report", value: { ...prev, enabled } as never });
  if (error) return { error: "errors.generic" };
  revalidatePath("/admin/umsatz");
  return { ok: true, message: "adminInsights.report.saved" };
}

export async function sendTestReportAction(): Promise<ActionState> {
  const user = await requireSuperAdmin();
  if (!rateLimit(`admin-report:${user.id}`, 3, 10 * 60_000)) return { error: "errors.rateLimited" };
  const queued = await sendAdminReportTo(user.id).catch(() => 0);
  return queued ? { ok: true, message: "adminInsights.report.sent" } : { error: "errors.generic" };
}

const reminderSchema = z.object({ org: z.uuid(), kind: z.enum(["trial_ending", "payment_failed"]) });

/** Persönliche Erinnerung an den Inhaber (Testphase endet / Zahlung fehlgeschlagen). Text in allen Sprachen, die DB wählt passend zum Empfänger. */
export async function sendReminderAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireSuperAdmin();
  const parsed = reminderSchema.safeParse({ org: form.get("org"), kind: form.get("kind") });
  if (!parsed.success) return { error: "errors.validation" };
  if (!rateLimit(`admin-reminder:${user.id}`, 30, 10 * 60_000)) return { error: "errors.rateLimited" };
  const { org, kind } = parsed.data;
  // Empfängerdaten aus der Handlungsliste (nur Organisationen, die dort tatsächlich stehen)
  const list = await loadActionList();
  const row = kind === "trial_ending" ? list.trials.find((r) => r.id === org) : list.payments.find((r) => r.id === org);
  if (!row) return { error: "errors.notFound" };
  const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const link = `${site}${row.kind === "personal" ? "/kunde/abo" : "/app/einstellungen/abo"}`;
  const firstName = (row.ownerName ?? "").trim().split(/\s+/)[0] ?? "";
  const bodies: Record<string, string> = {};
  for (const loc of locales) {
    const t = createTranslator(dictionaries[loc]);
    const name = firstName || (loc === "de" ? "zusammen" : loc === "tr" ? "" : "there");
    bodies[loc] = kind === "trial_ending"
      ? t("emails.reminder.trial.body", { name, product: brand.productName, date: formatDate((row as { trialEnd: string }).trialEnd, loc), link })
      : t("emails.reminder.payment.body", { name, product: brand.productName, link });
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_queue_reminder", {
    p_org: org, p_kind: kind, p_subject_key: kind === "trial_ending" ? "emails.reminder.trial.subject" : "emails.reminder.payment.subject", p_bodies: bodies,
  });
  if (error) return { error: error.message.includes("reminder_recent") ? "adminInsights.actions.recent" : "errors.generic" };
  revalidatePath("/admin/aufgaben");
  return { ok: true, message: "adminInsights.actions.reminded" };
}
