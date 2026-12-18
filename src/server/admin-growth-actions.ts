"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireSuperAdmin } from "@/server/auth";
import { createTranslator } from "@/i18n/translate";
import { messagesFor } from "@/i18n/dictionaries";
import { locales } from "@/i18n/config";
import { formatMoney } from "@/i18n/format";
import { publicEnv } from "@/lib/env";
import { brand } from "@/config/brand";
import type { ActionState } from "@/lib/action-state";

// Wachstumswerkzeuge im Super-Admin-Bereich: alle Aktionen nur für Plattform-Admins (App + RLS/RPC-Prüfung).

const uuid = z.uuid();
const optDate = z.preprocess((v) => (v === "" || v == null ? null : v), z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable());

// ---------- Gezielte Banner ----------
const bannerSchema = z.object({
  message: z.string().trim().min(1).max(500),
  tone: z.enum(["info", "warning", "success"]),
  audiences: z.array(z.enum(["coach", "client", "self"])).min(1).max(3),
  plans: z.array(z.string().regex(/^[a-z0-9_]{1,40}$/)).max(20),
  ends: optDate,
});

export async function createBannerAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireSuperAdmin();
  const parsed = bannerSchema.safeParse({ message: form.get("message"), tone: form.get("tone"), audiences: form.getAll("audiences"), plans: form.getAll("plans"), ends: form.get("ends") });
  if (!parsed.success) return { error: "errors.validation" };
  const { ends, ...v } = parsed.data;
  // Enddatum gilt bis Tagesende (Berlin, vereinfacht 23:59 UTC+1)
  const ends_at = ends ? new Date(`${ends}T22:59:00Z`).toISOString() : null;
  if (ends_at && new Date(ends_at) <= new Date()) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("system_banners").insert({ ...v, ends_at, created_by: user.id });
  if (error) return { error: "errors.generic" };
  revalidatePath("/admin/system");
  return { ok: true, message: "adminGrowth.banners.saved" };
}

export async function deleteBannerAction(id: string) {
  await requireSuperAdmin();
  if (!uuid.safeParse(id).success) return;
  const supabase = await createClient();
  await supabase.from("system_banners").delete().eq("id", id);
  revalidatePath("/admin/system");
}

// ---------- Wunschliste ----------
const wishUpdate = z.object({
  id: uuid,
  status: z.enum(["new", "open", "planned", "done", "declined"]),
  admin_note: z.string().trim().max(500).transform((v) => v || null),
});

export async function updateWishAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireSuperAdmin();
  const parsed = wishUpdate.safeParse({ id: form.get("id"), status: form.get("status"), admin_note: form.get("admin_note") ?? "" });
  if (!parsed.success) return { error: "errors.validation" };
  const { id, ...values } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("feature_wishes").update(values).eq("id", id);
  if (error) return { error: "errors.generic" };
  revalidatePath("/admin/wuensche");
  return { ok: true, message: "adminGrowth.wishesAdmin.saved" };
}

export async function deleteWishAdminAction(id: string) {
  await requireSuperAdmin();
  if (!uuid.safeParse(id).success) return;
  const supabase = await createClient();
  await supabase.from("feature_wishes").delete().eq("id", id);
  revalidatePath("/admin/wuensche");
}

// ---------- Rückgewinnung ----------
const winbackSchema = z.object({ org: uuid, promo: z.preprocess((v) => (v === "" || v == null ? null : v), uuid.nullable()) });

export async function sendWinbackAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireSuperAdmin();
  const parsed = winbackSchema.safeParse({ org: form.get("org"), promo: form.get("promo") });
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const [{ data: list }, promoRes] = await Promise.all([
    supabase.rpc("admin_winback_list", { p_days: 180 }),
    parsed.data.promo ? supabase.from("promo_codes").select("code, percent_off, amount_off_cents, currency, active").eq("id", parsed.data.promo).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const row = ((list ?? []) as unknown as { id: string; ownerName: string | null }[]).find((r) => r.id === parsed.data.org);
  if (!row) return { error: "errors.validation" };
  const promo = promoRes.data;
  if (parsed.data.promo && !promo?.active) return { error: "errors.validation" };
  const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const bodies: Record<string, string> = {};
  for (const locale of locales) {
    const t = createTranslator(messagesFor(locale));
    const name = row.ownerName?.split(" ")[0] || "";
    const parts = [t("emails.winback.body", { name, product: brand.productName, link: `${site}/neuerungen` })];
    if (promo) {
      const discount = promo.percent_off ? `${promo.percent_off} %` : formatMoney(promo.amount_off_cents ?? 0, locale, (promo.currency || "eur").toUpperCase());
      parts.push(t("emails.winback.code", { code: promo.code, discount }));
    }
    parts.push(t("emails.winback.outro", { start: `${site}/login`, product: brand.productName }));
    bodies[locale] = parts.join("\n\n");
  }
  const { error } = await supabase.rpc("admin_queue_winback", { p_org: parsed.data.org, p_bodies: bodies, ...(parsed.data.promo ? { p_promo: parsed.data.promo } : {}) });
  if (error) return { error: error.message.includes("winback_recent") ? "adminGrowth.winback.recent" : "errors.generic" };
  revalidatePath("/admin/rueckgewinnung");
  return { ok: true, message: "adminGrowth.winback.sent" };
}

// ---------- Partner ----------
const partnerSchema = z.object({
  code: uuid,
  email: z.string().trim().max(200).transform((v) => v || null).pipe(z.email().nullable()),
  pct: z.preprocess((v) => (v === "" || v == null ? null : Number(String(v).replace(",", "."))), z.number().min(0).max(50).nullable()),
});

export async function assignPartnerAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireSuperAdmin();
  const parsed = partnerSchema.safeParse({ code: form.get("code"), email: form.get("email") ?? "", pct: form.get("pct") });
  if (!parsed.success || (parsed.data.email && parsed.data.pct == null)) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_code_partner", { p_code: parsed.data.code, p_email: parsed.data.email ?? "", p_pct: parsed.data.pct ?? 0 });
  if (error) return { error: error.message.includes("user_not_found") ? "adminGrowth.partnerAdmin.userNotFound" : "errors.generic" };
  revalidatePath("/admin/partner");
  return { ok: true, message: "adminGrowth.partnerAdmin.assigned" };
}

export async function recordPayoutAction(partner: string, month: string) {
  await requireSuperAdmin();
  if (!uuid.safeParse(partner).success || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return;
  const supabase = await createClient();
  await supabase.rpc("admin_record_partner_payout", { p_partner: partner, p_month: month });
  revalidatePath("/admin/partner");
}

// ---------- A/B-Tests ----------
const textOpt = (max: number) => z.string().trim().max(max).optional().transform((v) => v || undefined);
const abSchema = z.object({
  name: z.string().trim().min(1).max(80),
  de_title: textOpt(120), de_subtitle: textOpt(300),
  en_title: textOpt(120), en_subtitle: textOpt(300),
  tr_title: textOpt(120), tr_subtitle: textOpt(300),
});

export async function createAbAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireSuperAdmin();
  const parsed = abSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const d = parsed.data;
  const variant_b: Record<string, { title?: string; subtitle?: string }> = {};
  for (const l of locales) {
    const title = d[`${l}_title` as const], subtitle = d[`${l}_subtitle` as const];
    if (title || subtitle) variant_b[l] = { ...(title ? { title } : {}), ...(subtitle ? { subtitle } : {}) };
  }
  if (!Object.keys(variant_b).length) return { error: "errors.validation" };
  const key = `t${Date.now().toString(36)}`;
  const supabase = await createClient();
  const { error } = await supabase.from("ab_experiments").insert({ key, name: d.name, variant_b });
  if (error) return { error: "errors.generic" };
  revalidatePath("/admin/ab-tests");
  return { ok: true, message: "adminGrowth.ab.created" };
}

const abKey = z.string().regex(/^[a-z0-9_]{2,40}$/);

export async function setAbActiveAction(key: string, active: boolean): Promise<{ error?: string }> {
  await requireSuperAdmin();
  if (!abKey.safeParse(key).success) return { error: "errors.validation" };
  const supabase = await createClient();
  const now = new Date().toISOString();
  const { error } = await supabase.from("ab_experiments").update(active ? { active: true, started_at: now, ended_at: null } : { active: false, ended_at: now }).eq("key", key);
  revalidatePath("/admin/ab-tests");
  revalidatePath("/");
  if (error) return { error: error.code === "23505" ? "adminGrowth.ab.oneActive" : "errors.generic" };
  return {};
}

export async function deleteAbAction(key: string) {
  await requireSuperAdmin();
  if (!abKey.safeParse(key).success) return;
  const supabase = await createClient();
  await supabase.from("ab_experiments").delete().eq("key", key);
  revalidatePath("/admin/ab-tests");
  revalidatePath("/");
}
