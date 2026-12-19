import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Datenexport (DSGVO Art. 15/20). Läuft immer im Kontext der anfragenden Person – RLS bestimmt, was enthalten ist.
 * Kunden erhalten ihre eigenen Daten; berechtigte Coaches (clients.export) die Daten eines Kunden ihrer Organisation.
 * Dateien werden als Metadaten (ID, Typ, Größe, Zeitpunkt) exportiert; Inhalte sind über /api/files/<id> abrufbar.
 */
const CLIENT_TABLES = [
  "client_status_events", "coach_client_assignments", "tasks", "program_assignments", "workout_sessions", "workout_sets", "personal_records",
  "nutrition_assignments", "nutrition_logs", "water_logs", "nutrition_feedback", "client_nutrition_settings", "saved_meals", "foods", "meal_photos", "meal_photo_comments",
  "checkin_schedules", "checkins", "checkin_answers", "checkin_attachments", "checkin_feedback",
  "body_measurements", "goals", "progress_photos", "habits", "habit_logs", "habit_comments", "activities", "activity_tracks", "running_plans", "client_achievements", "client_testimonials", "client_social_consents", "daily_checks",
  "appointments", "coaching_contracts", "coaching_payments", "library_reads", "course_enrollments", "course_progress", "class_bookings", "studio_visits", "lab_results", "cycle_entries", "cycle_settings", "recovery_logs", "recovery_settings", "health_shares", "onboarding_responses", "time_capsules", "clothing_goals", "habit_plans", "goal_contracts",
] as const;

const FILE_COLUMNS = "id, purpose, mime_type, size_bytes, status, created_at";
const ROW_LIMIT = 20_000;

export async function exportClientData(db: SupabaseClient, clientIds: string[], opts: { includeInternalNotes: boolean }) {
  if (!clientIds.length) return {};
  const out: Record<string, unknown> = {};
  const results = await Promise.all(CLIENT_TABLES.map((t) => db.from(t).select("*").in("client_id", clientIds).limit(ROW_LIMIT)));
  CLIENT_TABLES.forEach((t, i) => { out[t] = results[i].data ?? []; });
  let notes = db.from("client_notes").select("id, client_id, visibility, body, created_at, updated_at").in("client_id", clientIds).limit(ROW_LIMIT);
  if (!opts.includeInternalNotes) notes = notes.eq("visibility", "shared");
  const [noteRes, fileRes, convRes] = await Promise.all([
    notes,
    db.from("files").select(FILE_COLUMNS).in("client_id", clientIds).limit(ROW_LIMIT),
    db.from("conversation_members").select("conversation_id").in("client_id", clientIds),
  ]);
  out.notes = noteRes.data ?? [];
  out.files = fileRes.data ?? [];
  const convIds = Array.from(new Set((convRes.data ?? []).map((c) => c.conversation_id as string)));
  out.messages = convIds.length
    ? (await db.from("messages").select("id, conversation_id, sender_id, kind, body, created_at, edited_at, deleted_at").in("conversation_id", convIds).order("created_at").limit(ROW_LIMIT)).data ?? []
    : [];
  return out;
}

/** Eigene Kontodaten (unabhängig von Organisationen). */
export async function exportAccountData(db: SupabaseClient, userId: string) {
  const [profile, memberships, consents, privacy, prefs, pushSubs, notifications, clientRecords, tickets] = await Promise.all([
    db.from("profiles").select("*").eq("id", userId).maybeSingle(),
    db.from("organization_members").select("organization_id, role, status, created_at").eq("user_id", userId),
    db.from("consent_records").select("id, consent_document_id, organization_id, granted, granted_at, withdrawn_at, source").eq("user_id", userId),
    db.from("privacy_requests").select("id, organization_id, kind, status, created_at, completed_at").eq("user_id", userId),
    db.from("notification_preferences").select("channels, quiet_enabled, quiet_start, quiet_end, timezone").eq("user_id", userId).maybeSingle(),
    db.from("push_subscriptions").select("device_label, created_at, last_success_at").eq("user_id", userId),
    db.from("notifications").select("category, type_key, params, read_at, created_at").eq("user_id", userId).limit(ROW_LIMIT),
    db.from("clients").select("*").eq("user_id", userId),
    db.from("support_tickets").select("id, category, priority, status, subject, created_at, support_messages(is_staff, body, created_at)").eq("created_by", userId).limit(ROW_LIMIT),
  ]);
  return {
    profile: profile.data, memberships: memberships.data, consents: consents.data, privacy_requests: privacy.data,
    notification_preferences: prefs.data, push_devices: pushSubs.data, notifications: notifications.data, client_records: clientRecords.data ?? [], support_tickets: tickets.data ?? [],
  };
}

export function jsonDownload(payload: unknown, name: string) {
  return new Response(JSON.stringify(payload, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}

/** Zeitpunkt des ältesten offenen Löschantrags der Person (für den Hinweis in den Einstellungen), sonst null. */
export async function loadOpenDeletionRequestAt(db: SupabaseClient, userId: string): Promise<string | null> {
  const { data } = await db.from("privacy_requests").select("created_at").eq("user_id", userId).eq("kind", "erasure")
    .in("status", ["open", "in_progress"]).order("created_at", { ascending: true }).limit(1).maybeSingle();
  return (data?.created_at as string | undefined) ?? null;
}
