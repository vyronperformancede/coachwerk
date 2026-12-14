"use server";

import { demoBlocked } from "@/server/demo";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient, requirePermission } from "@/server/auth";
import { loadOrgTz } from "@/server/calendar";
import { expandSeries, zonedToUtc } from "@/lib/calendar";
import { rateLimit } from "@/lib/rate-limit";
import { parseMoney } from "@/lib/money";
import { connectConfig } from "@/lib/stripe";
import { createCheckoutForPayment, expireCheckoutForPayment } from "@/server/payment-checkout";
import type { ActionState } from "@/lib/action-state";

const uuid = z.string().uuid();
const KINDS = ["training", "checkin", "coaching_call", "consultation", "custom"] as const;
const LOCATIONS = ["in_person", "video", "phone"] as const;
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const localDateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
type Result = { ok: true } | { ok: false; error: string };

function revalidateCalendar() {
  revalidatePath("/app/kalender");
  revalidatePath("/kunde/kalender");
  revalidatePath("/app");
  revalidatePath("/kunde");
}

function mapError(message?: string): string {
  if (!message) return "errors.forbidden";
  if (message.includes("appointments_no_overlap") || message.includes("slot_unavailable") || message.includes("exclusion")) return "calendar.errors.overlap";
  if (message.includes("cancel_window_closed")) return "calendar.errors.cancelWindow";
  if (message.includes("host_invalid")) return "calendar.errors.host";
  if (message.includes("payment_unavailable")) return "bizTools.paidAppointments.errors.unavailable";
  if (message.includes("payment_pending")) return "bizTools.paidAppointments.errors.payFirst";
  if (message.includes("type_used_by_form")) return "bizTools.paidAppointments.errors.usedByForm";
  if (message.includes("rate_limited")) return "bizTools.paidAppointments.errors.tooManyHolds";
  return "errors.forbidden";
}

// ---------------------------------------------------------------------------
// Termintypen
// ---------------------------------------------------------------------------

export async function saveAppointmentTypeAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await requirePermission("calendar.manage");
  const parsed = z.object({
    id: z.union([z.literal(""), uuid]),
    name: z.string().trim().min(1).max(80),
    description: z.string().trim().max(1000),
    kind: z.enum(KINDS),
    duration: z.coerce.number().int().min(5).max(480),
    buffer: z.coerce.number().int().min(0).max(120),
    location: z.enum(LOCATIONS),
    locationDetail: z.string().trim().max(300),
    clientBookable: z.boolean(),
    minNotice: z.coerce.number().int().min(0).max(720),
    cancelNotice: z.coerce.number().int().min(0).max(720),
    maxDays: z.coerce.number().int().min(1).max(365),
    price: z.string().trim().max(20),
  }).safeParse({
    id: form.get("id") ?? "", name: form.get("name"), description: form.get("description") ?? "", kind: form.get("kind"),
    duration: form.get("duration"), buffer: form.get("buffer") ?? 0, location: form.get("location"), locationDetail: form.get("locationDetail") ?? "",
    clientBookable: form.get("clientBookable") === "on", minNotice: form.get("minNotice") ?? 24, cancelNotice: form.get("cancelNotice") ?? 24, maxDays: form.get("maxDays") ?? 60,
    price: form.get("price") ?? "",
  });
  if (!parsed.success) return { error: "errors.validation" };
  const p = parsed.data;
  // Preis optional: leer = kostenlos; Stripe verlangt mindestens 0,50
  const priceCents = parseMoney(p.price);
  if (priceCents === "invalid" || (priceCents !== null && (priceCents < 50 || priceCents > 10_000_000))) {
    return { error: "errors.validation", fieldErrors: { price: "bizTools.paidAppointments.priceInvalid" } };
  }
  const row = {
    name: p.name, description: p.description || null, kind: p.kind, duration_min: p.duration, buffer_min: p.buffer, location: p.location,
    location_detail: p.locationDetail || null, client_bookable: p.clientBookable, min_notice_hours: p.minNotice, cancel_notice_hours: p.cancelNotice, max_days_ahead: p.maxDays,
    price_cents: priceCents,
  };
  const supabase = await createClient();
  const { data: org } = await supabase.from("organizations").select("currency").eq("id", membership.organizationId).maybeSingle();
  const { error } = p.id
    ? await supabase.from("appointment_types").update(row).eq("id", p.id)
    : await supabase.from("appointment_types").insert({ ...row, currency: org?.currency ?? "EUR", organization_id: membership.organizationId });
  if (error) return { error: mapError(error.message) };
  revalidatePath("/app/kalender/einstellungen");
  return { ok: true, message: "calendar.types.saved" };
}

export async function archiveAppointmentTypeAction(id: string): Promise<Result> {
  await requirePermission("calendar.manage");
  if (!uuid.safeParse(id).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("appointment_types").update({ archived_at: new Date().toISOString() }).eq("id", id);
  if (error) return { ok: false, error: "errors.forbidden" };
  revalidatePath("/app/kalender/einstellungen");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Verfügbarkeit (eigene)
// ---------------------------------------------------------------------------

export async function saveAvailabilityAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { user, membership } = await requirePermission("calendar.manage");
  const rows: { organization_id: string; user_id: string; weekday: number; start_time: string; end_time: string }[] = [];
  for (let d = 0; d < 7; d++) {
    if (form.get(`day${d}`) !== "on") continue;
    for (const slot of [1, 2]) {
      const from = form.get(`from${d}_${slot}`);
      const to = form.get(`to${d}_${slot}`);
      if (!from && !to) continue;
      const f = time.safeParse(from);
      const t = time.safeParse(to);
      if (!f.success || !t.success || f.data >= t.data) return { error: "errors.validation", fieldErrors: { [`day${d}`]: "calendar.availability.invalid" } };
      rows.push({ organization_id: membership.organizationId, user_id: user.id, weekday: d, start_time: f.data, end_time: t.data });
    }
  }
  const supabase = await createClient();
  const del = await supabase.from("availability_rules").delete().eq("organization_id", membership.organizationId).eq("user_id", user.id);
  if (del.error) return { error: "errors.forbidden" };
  if (rows.length) {
    const { error } = await supabase.from("availability_rules").insert(rows);
    if (error) return { error: "errors.forbidden" };
  }
  revalidatePath("/app/kalender/einstellungen");
  return { ok: true, message: "calendar.availability.saved" };
}

export async function addExceptionAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { user, membership } = await requirePermission("calendar.manage");
  const parsed = z.object({ from: localDateTime, to: localDateTime, note: z.string().trim().max(200) })
    .safeParse({ from: form.get("from"), to: form.get("to"), note: form.get("note") ?? "" });
  if (!parsed.success) return { error: "errors.validation" };
  const tz = await loadOrgTz(membership.organizationId);
  const from = zonedToUtc(parsed.data.from, tz);
  const to = zonedToUtc(parsed.data.to, tz);
  if (!from || !to || to <= from) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("availability_exceptions").insert({
    organization_id: membership.organizationId, user_id: user.id, starts_at: from.toISOString(), ends_at: to.toISOString(), note: parsed.data.note || null,
  });
  if (error) return { error: "errors.forbidden" };
  revalidatePath("/app/kalender/einstellungen");
  return { ok: true, message: "calendar.availability.exceptionSaved" };
}

export async function deleteExceptionAction(id: string): Promise<Result> {
  await requirePermission("calendar.manage");
  if (!uuid.safeParse(id).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("availability_exceptions").delete().eq("id", id).select("id");
  if (error || !data?.length) return { ok: false, error: "errors.forbidden" };
  revalidatePath("/app/kalender/einstellungen");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Termine (Team)
// ---------------------------------------------------------------------------

export async function createAppointmentAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { user, membership } = await requirePermission("calendar.manage");
  const parsed = z.object({
    title: z.string().trim().min(1).max(120),
    kind: z.enum(KINDS),
    typeId: z.union([z.literal(""), uuid]),
    hostId: uuid,
    clientId: z.union([z.literal(""), uuid]),
    leadId: z.union([z.literal(""), uuid]),
    start: localDateTime,
    duration: z.coerce.number().int().min(5).max(720),
    location: z.enum(LOCATIONS),
    locationDetail: z.string().trim().max(300),
    meetingUrl: z.union([z.literal(""), z.string().trim().url().max(500).startsWith("https://")]),
    description: z.string().trim().max(2000),
    repeat: z.enum(["none", "weekly", "biweekly"]),
    count: z.coerce.number().int().min(1).max(52),
  }).safeParse({
    title: form.get("title"), kind: form.get("kind"), typeId: form.get("typeId") ?? "", hostId: form.get("hostId") || user.id,
    clientId: form.get("clientId") ?? "", leadId: form.get("leadId") ?? "", start: form.get("start"), duration: form.get("duration"), location: form.get("location"),
    locationDetail: form.get("locationDetail") ?? "", meetingUrl: form.get("meetingUrl") ?? "", description: form.get("description") ?? "",
    repeat: form.get("repeat") ?? "none", count: form.get("count") || 1,
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] = "errors.validation";
    return { error: "errors.validation", fieldErrors };
  }
  const p = parsed.data;
  const tz = await loadOrgTz(membership.organizationId);
  const starts = expandSeries(p.start, tz, p.repeat, p.count);
  if (!starts.length) return { error: "errors.validation" };
  const seriesId = starts.length > 1 ? randomUUID() : null;
  let buffer = 0;
  const supabase = await createClient();
  if (p.typeId) {
    const { data: type } = await supabase.from("appointment_types").select("buffer_min").eq("id", p.typeId).maybeSingle();
    buffer = type?.buffer_min ?? 0;
  }
  const firstId = randomUUID();
  const rows = starts.map((s, i) => ({
    id: i === 0 ? firstId : randomUUID(), organization_id: membership.organizationId, type_id: p.typeId || null, kind: p.kind, title: p.title,
    description: p.description || null, host_user_id: p.hostId, client_id: p.clientId || null, starts_at: s.toISOString(),
    ends_at: new Date(s.getTime() + p.duration * 60000).toISOString(), buffer_min: buffer, location: p.location,
    location_detail: p.locationDetail || null, meeting_url: p.meetingUrl || null, series_id: seriesId, created_by: user.id, lead_id: p.leadId || null,
  }));
  const { error } = await supabase.from("appointments").insert(rows);
  if (error) return { error: mapError(error.message) };
  // Erstgespräch mit Interessent: Pipeline-Status nachziehen (RLS prüft das Lead-Recht)
  if (p.leadId) await supabase.from("leads").update({ status: "call_scheduled" }).eq("id", p.leadId).in("status", ["new", "contacted"]);
  revalidateCalendar();
  redirect(`/app/kalender/${firstId}`);
}

export async function updateAppointmentAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await requirePermission("calendar.manage");
  const parsed = z.object({
    id: uuid,
    title: z.string().trim().min(1).max(120),
    kind: z.enum(KINDS),
    start: localDateTime,
    duration: z.coerce.number().int().min(5).max(720),
    location: z.enum(LOCATIONS),
    locationDetail: z.string().trim().max(300),
    meetingUrl: z.union([z.literal(""), z.string().trim().url().max(500).startsWith("https://")]),
    description: z.string().trim().max(2000),
  }).safeParse({
    id: form.get("id"), title: form.get("title"), kind: form.get("kind"), start: form.get("start"), duration: form.get("duration"),
    location: form.get("location"), locationDetail: form.get("locationDetail") ?? "", meetingUrl: form.get("meetingUrl") ?? "",
    description: form.get("description") ?? "",
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] = "errors.validation";
    return { error: "errors.validation", fieldErrors };
  }
  const p = parsed.data;
  const tz = await loadOrgTz(membership.organizationId);
  const startsAt = zonedToUtc(p.start, tz);
  if (!startsAt) return { error: "errors.validation", fieldErrors: { start: "errors.validation" } };
  const supabase = await createClient();
  // Nur geplante Termine lassen sich bearbeiten; RLS (Kalenderrecht) prüft zusätzlich den Zugriff
  const { data, error } = await supabase.from("appointments").update({
    title: p.title, kind: p.kind, starts_at: startsAt.toISOString(), ends_at: new Date(startsAt.getTime() + p.duration * 60000).toISOString(),
    location: p.location, location_detail: p.locationDetail || null, meeting_url: p.meetingUrl || null, description: p.description || null,
  }).eq("id", p.id).eq("status", "scheduled").select("id");
  if (error) return { error: mapError(error.message) };
  if (!data?.length) return { error: "errors.forbidden" };
  revalidateCalendar();
  revalidatePath(`/app/kalender/${p.id}`);
  return { ok: true, message: "calendar.detail.saved" };
}

export async function setAppointmentStatusAction(id: string, status: "scheduled" | "cancelled" | "completed" | "no_show", scope: "single" | "series" = "single", reason = ""): Promise<Result> {
  await requirePermission("calendar.manage");
  const parsed = z.object({ id: uuid, status: z.enum(["scheduled", "cancelled", "completed", "no_show"]), scope: z.enum(["single", "series"]), reason: z.string().trim().max(500) })
    .safeParse({ id, status, scope, reason });
  if (!parsed.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { data: appt } = await supabase.from("appointments").select("id, series_id, starts_at").eq("id", parsed.data.id).maybeSingle();
  if (!appt) return { ok: false, error: "errors.forbidden" };
  const patch = { status: parsed.data.status, cancel_reason: parsed.data.status === "cancelled" ? parsed.data.reason || null : null };
  let q = supabase.from("appointments").update(patch);
  q = parsed.data.scope === "series" && appt.series_id
    ? q.eq("series_id", appt.series_id).gte("starts_at", appt.starts_at).eq("status", "scheduled")
    : q.eq("id", appt.id);
  const { data, error } = await q.select("id");
  if (error || !data?.length) return { ok: false, error: mapError(error?.message) };
  revalidateCalendar();
  revalidatePath(`/app/kalender/${appt.id}`);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Kunde: buchen, absagen, verschieben
// ---------------------------------------------------------------------------

export async function loadSlotsAction(typeId: string, hostId: string, fromIso: string, toIso: string): Promise<{ ok: true; slots: string[] } | { ok: false; error: string }> {
  const { user } = await requireClient();
  const parsed = z.object({ typeId: uuid, hostId: uuid, from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) })
    .safeParse({ typeId, hostId, from: fromIso, to: toIso });
  if (!parsed.success) return { ok: false, error: "errors.validation" };
  if (!rateLimit(`slots:${user.id}`, 60, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("available_slots", { p_type: parsed.data.typeId, p_host: parsed.data.hostId, p_from: parsed.data.from, p_to: parsed.data.to });
  if (error) return { ok: false, error: "errors.forbidden" };
  return { ok: true, slots: (data ?? []).map((s: { starts_at: string }) => s.starts_at) };
}

export async function bookAppointmentAction(typeId: string, hostId: string, start: string, note: string): Promise<Result & { id?: string; checkoutUrl?: string }> {
  const { user, membership } = await requireClient();
  const parsed = z.object({ typeId: uuid, hostId: uuid, start: z.string().datetime({ offset: true }), note: z.string().trim().max(2000) })
    .safeParse({ typeId, hostId, start, note });
  if (!parsed.success) return { ok: false, error: "errors.validation" };
  if (!rateLimit(`book:${user.id}`, 10, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const supabase = await createClient();
  // Termintyp mit Preis: nur mit freigeschalteten Online-Zahlungen (Stripe Connect) – sonst gar nicht erst reservieren
  const { data: type } = await supabase.from("appointment_types").select("name, price_cents").eq("id", parsed.data.typeId).maybeSingle();
  if (type?.price_cents != null && !connectConfig().enabled) return { ok: false, error: "bizTools.paidAppointments.errors.unavailable" };
  const { data, error } = await supabase.rpc("book_appointment", { p_type: parsed.data.typeId, p_host: parsed.data.hostId, p_start: parsed.data.start, p_note: parsed.data.note });
  if (error) return { ok: false, error: mapError(error.message) };
  const id = data as string;
  revalidateCalendar();
  if (type?.price_cents == null) return { ok: true, id };
  // Bezahlter Termin: Zahlungslink auf dem Stripe-Konto des Coaches; scheitert er, Reservierung sofort wieder freigeben
  const { data: appt } = await supabase.from("appointments").select("payment_id").eq("id", id).maybeSingle();
  const checkout = appt?.payment_id
    ? await createCheckoutForPayment(appt.payment_id, membership.organizationId, {
      successPath: "/kunde/kalender?bezahlt=1", cancelPath: "/kunde/kalender?zahlung=abgebrochen", productName: type.name, expiresInMinutes: 30,
    })
    : { ok: false as const, error: "errors.generic" };
  if (!checkout.ok || !checkout.url) {
    await supabase.rpc("client_cancel_appointment", { p_id: id, p_reason: "" });
    revalidateCalendar();
    return { ok: false, error: "bizTools.paidAppointments.errors.checkout" };
  }
  return { ok: true, id, checkoutUrl: checkout.url };
}

/** Reservierten, noch unbezahlten Termin bezahlen (gültigen Zahlungslink wiederverwenden oder neu erzeugen). */
export async function payAppointmentAction(id: string): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const demo = await demoBlocked();
  if (demo) return demo;
  const { user, membership } = await requireClient();
  if (!uuid.safeParse(id).success) return { ok: false, error: "errors.validation" };
  if (!rateLimit(`pay-appt:${user.id}`, 10, 60_000)) return { ok: false, error: "errors.rateLimited" };
  if (!connectConfig().enabled) return { ok: false, error: "bizTools.paidAppointments.errors.unavailable" };
  const supabase = await createClient();
  const { data: a } = await supabase.from("appointments")
    .select("title, status, payment_id, payment_hold_until, coaching_payments(status, checkout_url, checkout_expires_at)").eq("id", id).maybeSingle();
  const pay = a?.coaching_payments;
  if (!a?.payment_id || !pay || a.status !== "scheduled" || !a.payment_hold_until || pay.status !== "open") return { ok: false, error: "bizTools.paidAppointments.errors.notPayable" };
  if (pay.checkout_url && pay.checkout_expires_at && new Date(pay.checkout_expires_at).getTime() > Date.now() + 60_000) return { ok: true, url: pay.checkout_url };
  const r = await createCheckoutForPayment(a.payment_id, membership.organizationId, {
    successPath: "/kunde/kalender?bezahlt=1", cancelPath: "/kunde/kalender?zahlung=abgebrochen", productName: a.title, expiresInMinutes: 30,
  });
  return r.ok && r.url ? { ok: true, url: r.url } : { ok: false, error: "bizTools.paidAppointments.errors.checkout" };
}

export async function clientCancelAction(id: string, reason: string): Promise<Result> {
  const { membership } = await requireClient();
  const parsed = z.object({ id: uuid, reason: z.string().trim().max(500) }).safeParse({ id, reason });
  if (!parsed.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { data: appt } = await supabase.from("appointments").select("payment_id, payment_hold_until").eq("id", parsed.data.id).maybeSingle();
  const { error } = await supabase.rpc("client_cancel_appointment", { p_id: parsed.data.id, p_reason: parsed.data.reason });
  if (error) return { ok: false, error: mapError(error.message) };
  // Unbezahlte Reservierung: offenen Stripe-Checkout beenden, damit nicht nachträglich gezahlt wird
  if (appt?.payment_id && appt.payment_hold_until) await expireCheckoutForPayment(appt.payment_id, membership.organizationId);
  revalidateCalendar();
  return { ok: true };
}

export async function clientRescheduleAction(id: string, start: string): Promise<Result> {
  await requireClient();
  const parsed = z.object({ id: uuid, start: z.string().datetime({ offset: true }) }).safeParse({ id, start });
  if (!parsed.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("client_reschedule_appointment", { p_id: parsed.data.id, p_start: parsed.data.start });
  if (error) return { ok: false, error: mapError(error.message) };
  revalidateCalendar();
  return { ok: true };
}
