"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/i18n/server";
import { getProfile, requireClient, requirePermission } from "@/server/auth";
import { buildContractText, loadOrgForContract } from "@/server/contracts";
import { requestTime } from "@/lib/time";
import type { ActionState } from "@/lib/action-state";
import { parseMoney } from "@/lib/money";
import { syncContractSubscription } from "@/server/package-booking";

const uuid = z.string().uuid();
const dateRe = /^\d{4}-\d{2}-\d{2}$/;
const BILLING = ["one_time", "monthly", "quarterly", "yearly"] as const;
type Result = { ok: true } | { ok: false; error: string };

/** "199", "199,90", "1.299,00" → Cent; leer → null. */
const parsePrice = parseMoney;
const lines = (raw: FormDataEntryValue | null) => String(raw ?? "").split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 30).map((l) => l.slice(0, 200));
const optInt = (min: number, max: number) => z.union([z.literal(""), z.coerce.number().int().min(min).max(max)]).transform((v) => (v === "" ? null : v));

function mapError(message?: string): string {
  if (!message) return "errors.forbidden";
  if (message.includes("package_full")) return "contracts.errors.packageFull";
  if (message.includes("contract_locked")) return "contracts.errors.locked";
  if (message.includes("content_changed")) return "contracts.client.contentChanged";
  if (/not_draft|not_pending|not_active|not_renewable|not_withdrawable/.test(message)) return "contracts.errors.state";
  return "errors.forbidden";
}

function revalidateContracts(id?: string) {
  revalidatePath("/app/vertraege");
  revalidatePath("/kunde/vertrag");
  if (id) revalidatePath(`/app/vertraege/${id}`);
}

// ---------------------------------------------------------------------------
// Pakete
// ---------------------------------------------------------------------------

export async function savePackageAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await requirePermission("contracts.manage");
  const price = parsePrice(form.get("price"));
  if (price === "invalid") return { error: "errors.validation", fieldErrors: { price: "errors.validation" } };
  const parsed = z.object({
    id: z.union([z.literal(""), uuid]),
    name: z.string().trim().min(1).max(120),
    description: z.string().trim().max(4000),
    billing: z.enum(BILLING),
    currency: z.string().regex(/^[A-Z]{3}$/),
    duration: optInt(1, 120),
    minTerm: z.coerce.number().int().min(0).max(120),
    notice: z.coerce.number().int().min(0).max(365),
    trial: z.coerce.number().int().min(0).max(90),
    autoRenew: z.boolean(),
    renewal: optInt(1, 24),
    maxClients: optInt(1, 100000),
    templateId: z.union([z.literal(""), uuid]),
    isActive: z.boolean(),
    onlineBooking: z.boolean(),
  }).safeParse({
    id: form.get("id") ?? "", name: form.get("name"), description: form.get("description") ?? "", billing: form.get("billing"), currency: form.get("currency") || "EUR",
    duration: form.get("duration") ?? "", minTerm: form.get("minTerm") || 0, notice: form.get("notice") || 0, trial: form.get("trial") || 0,
    autoRenew: form.get("autoRenew") === "on", renewal: form.get("renewal") ?? "", maxClients: form.get("maxClients") ?? "", templateId: form.get("templateId") ?? "",
    isActive: form.get("isActive") === "on", onlineBooking: form.get("onlineBooking") === "on",
  });
  if (!parsed.success) return { error: "errors.validation", fieldErrors: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), "errors.validation"])) };
  const p = parsed.data;
  if (p.autoRenew && !p.renewal) return { error: "errors.validation", fieldErrors: { renewal: "errors.validation" } };
  // Online buchbar nur mit festem Preis (Stripe: mindestens 0,50)
  if (p.onlineBooking && (price == null || price < 50)) return { error: "packageBooking.errors.priceRequired", fieldErrors: { price: "packageBooking.errors.priceRequired" } };
  const row = {
    name: p.name, description: p.description || null, billing: p.billing, price_cents: price, currency: p.currency, duration_months: p.duration,
    min_term_months: p.minTerm, notice_days: p.notice, trial_days: p.trial, auto_renew: p.autoRenew, renewal_months: p.autoRenew ? p.renewal : null,
    services: lines(form.get("services")), max_clients: p.maxClients, template_id: p.templateId || null, is_active: p.isActive,
    online_booking: p.onlineBooking,
  };
  const supabase = await createClient();
  const { error } = p.id
    ? await supabase.from("coaching_packages").update(row).eq("id", p.id)
    : await supabase.from("coaching_packages").insert({ ...row, organization_id: membership.organizationId });
  if (error) return { error: "errors.forbidden" };
  revalidatePath("/app/vertraege/pakete");
  if (!p.id) redirect("/app/vertraege/pakete");
  return { ok: true, message: "common.savedSuccess" };
}

export async function archivePackageAction(id: string): Promise<Result> {
  await requirePermission("contracts.manage");
  if (!uuid.safeParse(id).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("coaching_packages").update({ archived_at: new Date().toISOString(), is_active: false }).eq("id", id);
  if (error) return { ok: false, error: "errors.forbidden" };
  revalidatePath("/app/vertraege/pakete");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Vorlagen
// ---------------------------------------------------------------------------

export async function saveTemplateAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await requirePermission("contracts.manage");
  const parsed = z.object({
    id: z.union([z.literal(""), uuid]), name: z.string().trim().min(1).max(120), body: z.string().trim().min(1).max(60000), reviewed: z.boolean(),
  }).safeParse({ id: form.get("id") ?? "", name: form.get("name"), body: form.get("body"), reviewed: form.get("reviewed") === "on" });
  if (!parsed.success) return { error: "errors.validation" };
  const p = parsed.data;
  const supabase = await createClient();
  const id = p.id || randomUUID();
  if (p.id) {
    const { error } = await supabase.from("contract_templates").update({ name: p.name, body: p.body }).eq("id", p.id);
    if (error) return { error: "errors.forbidden" };
    // Prüfvermerk separat setzen: nach einer Textänderung setzt die DB ihn zurück, daher erst danach bestätigen
    const { data: cur } = await supabase.from("contract_templates").select("reviewed_at").eq("id", p.id).single();
    if (p.reviewed && !cur?.reviewed_at) await supabase.from("contract_templates").update({ reviewed_at: new Date().toISOString() }).eq("id", p.id);
    if (!p.reviewed && cur?.reviewed_at) await supabase.from("contract_templates").update({ reviewed_at: null }).eq("id", p.id);
  } else {
    const { error } = await supabase.from("contract_templates").insert({ id, organization_id: membership.organizationId, name: p.name, body: p.body });
    if (error) return { error: "errors.forbidden" };
  }
  revalidatePath("/app/vertraege/vorlagen");
  if (!p.id) redirect(`/app/vertraege/vorlagen/${id}`);
  revalidatePath(`/app/vertraege/vorlagen/${id}`);
  return { ok: true, message: "common.savedSuccess" };
}

export async function archiveTemplateAction(id: string): Promise<Result> {
  await requirePermission("contracts.manage");
  if (!uuid.safeParse(id).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("contract_templates").update({ archived_at: new Date().toISOString() }).eq("id", id);
  if (error) return { ok: false, error: "errors.forbidden" };
  revalidatePath("/app/vertraege/vorlagen");
  redirect("/app/vertraege/vorlagen");
}

// ---------------------------------------------------------------------------
// Verträge (Team)
// ---------------------------------------------------------------------------

function parseContract(form: FormData) {
  const price = parsePrice(form.get("price"));
  const parsed = z.object({
    clientId: uuid,
    packageId: z.union([z.literal(""), uuid]),
    templateId: z.union([z.literal(""), uuid]),
    leadId: z.union([z.literal(""), uuid]),
    title: z.string().trim().min(1).max(160),
    billing: z.enum(BILLING),
    currency: z.string().regex(/^[A-Z]{3}$/),
    start: z.string().regex(dateRe),
    end: z.union([z.literal(""), z.string().regex(dateRe)]),
    minTermEnd: z.union([z.literal(""), z.string().regex(dateRe)]),
    notice: z.coerce.number().int().min(0).max(365),
    trial: z.coerce.number().int().min(0).max(90),
    autoRenew: z.boolean(),
    renewal: optInt(1, 24),
    terms: z.string().trim().max(8000),
  }).safeParse({
    clientId: form.get("clientId"), packageId: form.get("packageId") ?? "", templateId: form.get("templateId") ?? "", leadId: form.get("leadId") ?? "",
    title: form.get("title"), billing: form.get("billing"), currency: form.get("currency") || "EUR", start: form.get("start"), end: form.get("end") ?? "",
    minTermEnd: form.get("minTermEnd") ?? "", notice: form.get("notice") || 0, trial: form.get("trial") || 0, autoRenew: form.get("autoRenew") === "on",
    renewal: form.get("renewal") ?? "", terms: form.get("terms") ?? "",
  });
  if (!parsed.success || price === "invalid") {
    const fields: Record<string, string> = price === "invalid" ? { price: "errors.validation" } : {};
    for (const i of parsed.success ? [] : parsed.error.issues) fields[String(i.path[0])] = "errors.validation";
    return { error: { error: "errors.validation", fieldErrors: fields } as ActionState };
  }
  const p = parsed.data;
  if ((p.end && p.end < p.start) || (p.minTermEnd && p.minTermEnd < p.start)) return { error: { error: "errors.validation", fieldErrors: { end: "errors.validation" } } as ActionState };
  if (p.autoRenew && (!p.renewal || !p.end)) return { error: { error: "errors.validation", fieldErrors: { renewal: "errors.validation" } } as ActionState };
  return {
    row: {
      client_id: p.clientId, package_id: p.packageId || null, template_id: p.templateId || null, lead_id: p.leadId || null, title: p.title, billing: p.billing,
      price_cents: price, currency: p.currency, start_date: p.start, end_date: p.end || null, min_term_end: p.minTermEnd || null, notice_days: p.notice,
      trial_days: p.trial, auto_renew: p.autoRenew, renewal_months: p.autoRenew ? p.renewal : null, services: lines(form.get("services")),
      individual_terms: p.terms || null,
    },
  };
}

export async function createContractAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { user, membership } = await requirePermission("contracts.manage");
  const r = parseContract(form);
  if (!r.row) return r.error!;
  const id = randomUUID();
  const supabase = await createClient();
  const { error } = await supabase.from("coaching_contracts").insert({ ...r.row, id, organization_id: membership.organizationId, created_by: user.id });
  if (error) return { error: mapError(error.message) };
  revalidateContracts();
  redirect(`/app/vertraege/${id}`);
}

export async function updateContractDraftAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requirePermission("contracts.manage");
  const id = uuid.safeParse(form.get("id"));
  const r = parseContract(form);
  if (!id.success) return { error: "errors.validation" };
  if (!r.row) return r.error!;
  const { client_id: _ignored, ...row } = r.row;
  void _ignored;
  const supabase = await createClient();
  const { error } = await supabase.from("coaching_contracts").update(row).eq("id", id.data).eq("status", "draft");
  if (error) return { error: mapError(error.message) };
  revalidateContracts(id.data);
  return { ok: true, message: "common.savedSuccess" };
}

/** Vertragstext erzeugen und festschreiben (Vorschau und Versand nutzen dieselbe Funktion). */
export async function sendContractAction(id: string): Promise<Result> {
  const { membership } = await requirePermission("contracts.manage");
  if (!uuid.safeParse(id).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { data: c } = await supabase.from("coaching_contracts").select("*, clients(first_name, last_name), coaching_packages(name), contract_templates(body)").eq("id", id).maybeSingle();
  if (!c || c.status !== "draft") return { ok: false, error: "contracts.errors.state" };
  const { t, locale } = await getT();
  const [org, profile] = await Promise.all([loadOrgForContract(membership.organizationId), getProfile()]);
  const body = buildContractText(c.contract_templates?.body ?? null, c, {
    client: `${c.clients?.first_name ?? ""} ${c.clients?.last_name ?? ""}`.trim(), clientFirst: c.clients?.first_name ?? "", org,
    coach: profile?.display_name || profile?.full_name || "", packageName: c.coaching_packages?.name ?? null, today: new Date(requestTime()).toISOString().slice(0, 10),
  }, t, locale);
  const { error } = await supabase.rpc("send_contract", { p_contract: id, p_body: body });
  if (error) return { ok: false, error: mapError(error.message) };
  revalidateContracts(id);
  return { ok: true };
}

async function simpleRpc(name: "withdraw_contract" | "end_contract", id: string): Promise<Result> {
  await requirePermission("contracts.manage");
  if (!uuid.safeParse(id).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc(name, { p_contract: id });
  if (error) return { ok: false, error: mapError(error.message) };
  // Online gebuchte Abos beim Coach in Stripe mitbeenden (nach erfolgreicher, per RLS geprüfter Änderung)
  await syncContractSubscription(id);
  revalidateContracts(id);
  return { ok: true };
}
export async function withdrawContractAction(id: string): Promise<Result> { return simpleRpc("withdraw_contract", id); }
export async function endContractAction(id: string): Promise<Result> { return simpleRpc("end_contract", id); }

export async function renewContractAction(id: string, months: number): Promise<Result> {
  await requirePermission("contracts.manage");
  const parsed = z.object({ id: uuid, months: z.number().int().min(1).max(60) }).safeParse({ id, months });
  if (!parsed.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("renew_contract", { p_contract: id, p_months: months });
  if (error) return { ok: false, error: mapError(error.message) };
  await syncContractSubscription(id);
  revalidateContracts(id);
  return { ok: true };
}

export async function deleteContractAction(id: string): Promise<Result> {
  await requirePermission("contracts.manage");
  if (!uuid.safeParse(id).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error, count } = await supabase.from("coaching_contracts").delete({ count: "exact" }).eq("id", id);
  if (error || !count) return { ok: false, error: "contracts.errors.state" };
  revalidateContracts();
  redirect("/app/vertraege");
}

/** Kündigung durch Team oder Kunde (RLS/RPC prüfen die Berechtigung). */
export async function cancelContractAction(id: string, reason: string, as: "staff" | "client"): Promise<Result> {
  if (as === "staff") await requirePermission("contracts.manage"); else await requireClient();
  const parsed = z.object({ id: uuid, reason: z.string().trim().max(1000) }).safeParse({ id, reason });
  if (!parsed.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_contract", { p_contract: id, p_reason: parsed.data.reason || undefined });
  if (error) return { ok: false, error: mapError(error.message) };
  await syncContractSubscription(id);
  revalidateContracts(id);
  revalidatePath(`/kunde/vertrag/${id}`);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Kunde
// ---------------------------------------------------------------------------

export async function acceptContractAction(id: string, sha256: string): Promise<Result> {
  await requireClient();
  const parsed = z.object({ id: uuid, sha: z.string().regex(/^[0-9a-f]{64}$/) }).safeParse({ id, sha: sha256 });
  if (!parsed.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_contract", { p_contract: id, p_sha256: parsed.data.sha });
  if (error) return { ok: false, error: mapError(error.message) };
  revalidateContracts(id);
  revalidatePath(`/kunde/vertrag/${id}`);
  revalidatePath("/kunde");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Angebot an Interessenten
// ---------------------------------------------------------------------------

export async function saveLeadOfferAction(leadId: string, packageId: string): Promise<Result> {
  const { user, membership } = await requirePermission("leads.manage");
  const parsed = z.object({ leadId: uuid, packageId: z.union([z.literal(""), uuid]) }).safeParse({ leadId, packageId });
  if (!parsed.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { data: lead } = await supabase.from("leads").select("status").eq("id", leadId).maybeSingle();
  if (!lead) return { ok: false, error: "errors.forbidden" };
  const advance = parsed.data.packageId && ["new", "contacted", "call_scheduled"].includes(lead.status);
  const { error } = await supabase.from("leads").update({ package_id: parsed.data.packageId || null, ...(advance ? { status: "offer_sent" as const } : {}) }).eq("id", leadId);
  if (error) return { ok: false, error: "errors.forbidden" };
  if (parsed.data.packageId) {
    const { data: pkg } = await supabase.from("coaching_packages").select("name").eq("id", parsed.data.packageId).maybeSingle();
    const { t } = await getT();
    await supabase.from("lead_activities").insert({ organization_id: membership.organizationId, lead_id: leadId, kind: "note", body: `${t("contracts.offer.title")}: ${pkg?.name ?? ""}`, created_by: user.id });
  }
  revalidatePath(`/app/interessenten/${leadId}`);
  revalidatePath("/app/interessenten");
  return { ok: true };
}
