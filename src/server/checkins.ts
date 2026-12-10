import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { rowValue, type Answers, type Question } from "@/lib/checkins/questions";
import type { AttachmentRef } from "@/components/checkins/answers";

type DB = SupabaseClient<Database>;

export async function loadAnswers(supabase: DB, checkinId: string) {
  const [{ data: rows }, { data: att }] = await Promise.all([
    supabase.from("checkin_answers").select("question_key, value_number, value_text, value_bool, value_choices").eq("checkin_id", checkinId),
    supabase.from("checkin_attachments").select("file_id, question_key, files(mime_type)").eq("checkin_id", checkinId),
  ]);
  const answers: Answers = {};
  for (const r of rows ?? []) answers[r.question_key] = rowValue(r);
  const attachments: AttachmentRef[] = (att ?? []).map((a) => ({
    file_id: a.file_id, question_key: a.question_key, mime: (a.files as { mime_type: string } | null)?.mime_type ?? "",
  }));
  for (const a of attachments) answers[a.question_key] = [...((answers[a.question_key] as string[] | undefined) ?? []), a.file_id];
  return { answers, attachments };
}

export async function loadCheckin(supabase: DB, id: string) {
  const { data } = await supabase.from("checkins")
    .select("id, organization_id, client_id, title, questions, due_date, status, client_note, call_requested, needs_followup, submitted_at, reviewed_at, completed_at, clients(first_name, last_name)")
    .eq("id", id).maybeSingle();
  if (!data) return null;
  return { ...data, questions: data.questions as unknown as Question[] };
}

/** Letzter eingereichter Check-in vor diesem (für Vergleiche). */
export async function loadPreviousCheckin(supabase: DB, clientId: string, beforeDue: string, excludeId: string) {
  const { data } = await supabase.from("checkins").select("id, due_date")
    .eq("client_id", clientId).neq("id", excludeId).not("submitted_at", "is", null).lte("due_date", beforeDue)
    .order("due_date", { ascending: false }).order("submitted_at", { ascending: false }).limit(1).maybeSingle();
  if (!data) return null;
  return { ...data, ...(await loadAnswers(supabase, data.id)) };
}

export async function loadFeedback(supabase: DB, checkinId: string) {
  const { data } = await supabase.from("checkin_feedback")
    .select("id, kind, body, file_id, author_id, created_at").eq("checkin_id", checkinId).order("created_at");
  const authorIds = [...new Set((data ?? []).map((f) => f.author_id).filter(Boolean))] as string[];
  const { data: profiles } = authorIds.length ? await supabase.from("profiles").select("id, full_name").in("id", authorIds) : { data: [] };
  const names = new Map((profiles ?? []).map((p) => [p.id, p.full_name]));
  return (data ?? []).map((f) => ({ ...f, author: f.author_id ? names.get(f.author_id) ?? "" : "" }));
}
