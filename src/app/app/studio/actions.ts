"use server";

import { randomUUID, createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { loadOrgTz } from "@/server/calendar";
import { expandSeries } from "@/lib/calendar";
import { MAX_REPEAT_WEEKS, parseCheckinPayload } from "@/lib/studio";
import { rateLimit } from "@/lib/rate-limit";
import type { ActionState } from "@/lib/action-state";

const uuid = z.string().uuid();
const optUuid = z.union([z.literal(""), z.string().uuid()]).transform((v) => v || null);
const localDt = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);

function mapError(message?: string): string {
  const m = message ?? "";
  if (m.includes("room_conflict")) return "studio.errors.roomConflict";
  if (m.includes("trainer_conflict")) return "studio.errors.trainerConflict";
  if (m.includes("room_capacity")) return "studio.errors.roomCapacity";
  if (m.includes("class_full")) return "studio.errors.full";
  if (m.includes("token_used")) return "studio.errors.tokenUsed";
  if (m.includes("token_expired")) return "studio.errors.tokenExpired";
  if (m.includes("token_invalid")) return "studio.errors.tokenInvalid";
  if (m.includes("not_booked")) return "studio.errors.notBooked";
  if (m.includes("not_today")) return "studio.errors.notToday";
  if (m.includes("not_allowed")) return "studio.errors.notAllowed";
  if (m.includes("duplicate key")) return "studio.errors.duplicate";
  if (m.includes("forbidden")) return "errors.forbidden";
  if (m.includes("not_found")) return "errors.notFound";
  return "errors.generic";
}

// --- Standorte, Räume, Mitarbeiterzuordnung ---------------------------------

export async function saveLocationAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await requirePermission("studio.manage");
  const parsed = z.object({
    id: optUuid, name: z.string().trim().min(1).max(120), address: z.string().trim().max(300).transform((v) => v || null),
    is_active: z.literal("on").optional(),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const { id, is_active, ...values } = parsed.data;
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("locations").update({ ...values, is_active: !!is_active }).eq("id", id)
    : await supabase.from("locations").insert({ ...values, organization_id: membership.organizationId });
  if (error) return { error: mapError(error.message) };
  revalidatePath("/app/studio/standorte");
  return { ok: true, message: "studio.saved" };
}

export async function addRoomAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await requirePermission("studio.manage");
  const parsed = z.object({ location: uuid, name: z.string().trim().min(1).max(120), capacity: z.union([z.literal(""), z.coerce.number().int().min(1).max(1000)]) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("location_rooms").insert({
    location_id: parsed.data.location, organization_id: membership.organizationId, name: parsed.data.name, capacity: parsed.data.capacity === "" ? null : parsed.data.capacity,
  });
  if (error) return { error: mapError(error.message) };
  revalidatePath("/app/studio/standorte");
  return { ok: true, message: "studio.saved" };
}

export async function deleteRoomAction(form: FormData) {
  await requirePermission("studio.manage");
  const supabase = await createClient();
  await supabase.from("location_rooms").delete().eq("id", uuid.parse(form.get("id")));
  revalidatePath("/app/studio/standorte");
}

export async function saveLocationStaffAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await requirePermission("organization.manage");
  const location = uuid.safeParse(form.get("location"));
  const members = z.array(uuid).max(200).safeParse(form.getAll("members"));
  if (!location.success || !members.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error: dErr } = await supabase.from("location_staff").delete().eq("location_id", location.data);
  if (dErr) return { error: mapError(dErr.message) };
  if (members.data.length) {
    const { error } = await supabase.from("location_staff").insert(members.data.map((m) => ({ location_id: location.data, member_id: m, organization_id: membership.organizationId })));
    if (error) return { error: mapError(error.message) };
  }
  revalidatePath("/app/studio/standorte");
  return { ok: true, message: "studio.saved" };
}

// --- Kursplan ----------------------------------------------------------------

export async function createClassAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await requirePermission("studio.manage");
  const parsed = z.object({
    location_id: uuid, room_id: optUuid, trainer_user_id: optUuid, title: z.string().trim().min(1).max(120),
    description: z.string().trim().max(2000).transform((v) => v || null), start: localDt,
    duration: z.coerce.number().int().min(10).max(720), capacity: z.coerce.number().int().min(1).max(500),
    cancel_hours: z.coerce.number().int().min(0).max(168), weeks: z.coerce.number().int().min(1).max(MAX_REPEAT_WEEKS),
    waitlist: z.literal("on").optional(),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const { start, duration, weeks, waitlist, ...p } = parsed.data;
  const tz = await loadOrgTz(membership.organizationId);
  const starts = expandSeries(start, tz, weeks > 1 ? "weekly" : "none", weeks);
  if (!starts.length || starts[0].getTime() < Date.now() - 60_000) return { error: "studio.errors.past" };
  const series = weeks > 1 ? randomUUID() : null;
  const rows = starts.map((s) => ({
    ...p, id: randomUUID(), organization_id: membership.organizationId, waitlist: !!waitlist, series_id: series,
    starts_at: s.toISOString(), ends_at: new Date(s.getTime() + duration * 60_000).toISOString(),
  }));
  const supabase = await createClient();
  const { error } = await supabase.from("studio_classes").insert(rows);
  if (error) return { error: mapError(error.message) };
  revalidatePath("/app/studio");
  return { ok: true, message: weeks > 1 ? "studio.seriesCreated" : "studio.classCreated", data: { n: String(rows.length) } };
}

export async function cancelClassAction(form: FormData) {
  await requirePermission("studio.manage");
  const id = uuid.parse(form.get("id"));
  const supabase = await createClient();
  await supabase.from("studio_classes").update({ cancelled_at: new Date().toISOString() }).eq("id", id).is("cancelled_at", null);
  revalidatePath(`/app/studio/${id}`);
  redirect(`/app/studio/${id}`);
}

export async function setBookingAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requirePermission("studio.checkin");
  const parsed = z.object({ class: uuid, client: uuid, status: z.enum(["booked", "attended", "no_show", "cancelled"]) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("staff_set_booking", { p_class: parsed.data.class, p_client: parsed.data.client, p_status: parsed.data.status });
  if (error) return { error: mapError(error.message) };
  revalidatePath(`/app/studio/${parsed.data.class}`);
  return { ok: true, message: "studio.saved" };
}

// --- QR-Check-in ---------------------------------------------------------------

export type CheckInResult = { ok: true; name: string; kind: string } | { ok: false; error: string };

export async function checkInAction(payload: string, location: string, classId: string): Promise<CheckInResult> {
  const { user } = await requirePermission("studio.checkin");
  if (!rateLimit(`checkin-scan:${user.id}`, 120, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const token = parseCheckinPayload(String(payload ?? ""));
  if (!token) return { ok: false, error: "studio.errors.tokenInvalid" };
  if (!uuid.safeParse(location).success || (classId && !uuid.safeParse(classId).success)) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("studio_check_in", {
    p_hash: createHash("sha256").update(token).digest("hex"), p_location: location, p_class: classId || undefined,
  });
  if (error) return { ok: false, error: mapError(error.message) };
  const r = data as { name: string; kind: string };
  revalidatePath("/app/studio");
  return { ok: true, name: r.name, kind: r.kind };
}
