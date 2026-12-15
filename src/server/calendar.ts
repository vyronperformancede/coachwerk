import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

export type AppointmentKind = Database["public"]["Enums"]["appointment_kind"];
export type AppointmentStatus = Database["public"]["Enums"]["appointment_status"];
export type AppointmentLocation = Database["public"]["Enums"]["appointment_location"];

const APPT_FIELDS = "id, type_id, kind, title, description, host_user_id, client_id, starts_at, ends_at, location, location_detail, meeting_url, status, series_id, booked_by_client, cancel_reason, cancelled_at, created_at, updated_at, payment_id, payment_hold_until, clients(first_name, last_name), coaching_payments(status, amount_cents, currency)";

export async function loadAppointmentsBetween(fromIso: string, toIso: string, opts: { hostId?: string; clientId?: string; includeCancelled?: boolean } = {}) {
  const supabase = await createClient();
  let q = supabase.from("appointments").select(APPT_FIELDS).gte("starts_at", fromIso).lt("starts_at", toIso).order("starts_at").limit(500);
  if (opts.hostId) q = q.eq("host_user_id", opts.hostId);
  if (opts.clientId) q = q.eq("client_id", opts.clientId);
  if (!opts.includeCancelled) q = q.neq("status", "cancelled");
  const { data } = await q;
  return data ?? [];
}

export async function loadUpcoming(limit = 5, opts: { clientId?: string; hostId?: string } = {}) {
  const supabase = await createClient();
  let q = supabase.from("appointments").select(APPT_FIELDS).eq("status", "scheduled").gte("ends_at", new Date().toISOString()).order("starts_at").limit(limit);
  if (opts.clientId) q = q.eq("client_id", opts.clientId);
  if (opts.hostId) q = q.eq("host_user_id", opts.hostId);
  const { data } = await q;
  return data ?? [];
}

export async function loadAppointment(id: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("appointments").select(APPT_FIELDS).eq("id", id).maybeSingle();
  return data;
}

export async function loadAppointmentTypes(includeArchived = false) {
  const supabase = await createClient();
  let q = supabase.from("appointment_types").select("*").order("name");
  if (!includeArchived) q = q.is("archived_at", null);
  const { data } = await q;
  return data ?? [];
}

export async function loadAvailability(userId: string) {
  const supabase = await createClient();
  const [{ data: rules }, { data: exceptions }] = await Promise.all([
    supabase.from("availability_rules").select("id, weekday, start_time, end_time").eq("user_id", userId).order("weekday").order("start_time"),
    supabase.from("availability_exceptions").select("id, starts_at, ends_at, note").eq("user_id", userId).gte("ends_at", new Date().toISOString()).order("starts_at").limit(50),
  ]);
  return { rules: rules ?? [], exceptions: exceptions ?? [] };
}

/** Aktive Teammitglieder (Gastgeber) mit Namen. */
export async function loadHosts(orgId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("organization_members").select("user_id, profiles(full_name, display_name)")
    .eq("organization_id", orgId).eq("status", "active").not("role", "in", "(client,prospect)").limit(200);
  return (data ?? []).map((m) => ({ id: m.user_id, name: m.profiles?.display_name || m.profiles?.full_name || "Team" }));
}

export async function loadClientOptions(orgId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("clients").select("id, first_name, last_name").eq("organization_id", orgId).is("archived_at", null).order("first_name").limit(1000);
  return (data ?? []).map((c) => ({ id: c.id, name: `${c.first_name} ${c.last_name}`.trim() }));
}

export async function loadOrgTz(orgId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("organizations").select("timezone").eq("id", orgId).maybeSingle();
  return data?.timezone ?? "Europe/Berlin";
}
