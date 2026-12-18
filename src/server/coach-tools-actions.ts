"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient, requirePermission, requireStaff, requireUser } from "@/server/auth";
import { rateLimit } from "@/lib/rate-limit";
import { REPLY_PROMISE_HOURS } from "@/lib/coach-tools/reply-promise";

type Result = { ok: true } | { ok: false; error: string };
const TOPICS = ["training", "nutrition", "progress", "health", "other"] as const;

// ---------------- M12 Fragen-Kiste ----------------

/** Kunde: Frage für den nächsten Termin notieren (max. 30 offene, Trigger). */
export async function addQuestionAction(payload: unknown): Promise<Result> {
  const { membership, clientId, user } = await requireClient();
  if (membership.kind === "personal") return { ok: false, error: "errors.forbidden" };
  if (!rateLimit(`question:${user.id}`, 20, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const p = z.object({ body: z.string().trim().min(2).max(500), topic: z.enum(TOPICS) }).safeParse(payload);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("client_questions").insert({ organization_id: membership.organizationId, client_id: clientId, ...p.data });
  if (error) return { ok: false, error: error.message.includes("question_limit") ? "coachTools.questions.limit" : "errors.generic" };
  revalidatePath("/kunde/fragen");
  return { ok: true };
}

export async function deleteQuestionAction(id: unknown): Promise<Result> {
  await requireClient();
  const p = z.string().uuid().safeParse(id);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("client_questions").delete().eq("id", p.data);
  if (error) return { ok: false, error: "errors.generic" };
  revalidatePath("/kunde/fragen");
  return { ok: true };
}

/** Coach: Frage beantworten oder wieder öffnen (Zugriff auf den Kunden prüft RLS). */
export async function answerQuestionAction(payload: unknown): Promise<Result> {
  const { user } = await requireStaff();
  if (!rateLimit(`answer-q:${user.id}`, 60, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const p = z.object({ id: z.string().uuid(), answer: z.string().trim().max(1000), reopen: z.boolean() }).safeParse(payload);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("client_questions")
    .update(p.data.reopen ? { status: "open" } : { status: "answered", answer: p.data.answer || null })
    .eq("id", p.data.id).select("client_id").maybeSingle();
  if (error || !data) return { ok: false, error: "errors.generic" };
  revalidatePath(`/app/kunden/${data.client_id}`);
  return { ok: true };
}

// ---------------- M13 Klienten-Gedächtnis ----------------

export async function addMemoryAction(payload: unknown): Promise<Result> {
  const { user, membership } = await requireStaff();
  if (!rateLimit(`memory:${user.id}`, 30, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const p = z.object({
    clientId: z.string().uuid(), body: z.string().trim().min(2).max(200),
    remindOn: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]),
  }).safeParse(payload);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("client_memories").insert({ organization_id: membership.organizationId, client_id: p.data.clientId,
    body: p.data.body, remind_on: p.data.remindOn || null, created_by: user.id });
  if (error) return { ok: false, error: error.message.includes("memory_limit") ? "coachTools.memory.limit" : "errors.generic" };
  revalidatePath(`/app/kunden/${p.data.clientId}`);
  return { ok: true };
}

export async function deleteMemoryAction(id: unknown): Promise<Result> {
  await requireStaff();
  const p = z.string().uuid().safeParse(id);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("client_memories").delete().eq("id", p.data).select("client_id").maybeSingle();
  if (error) return { ok: false, error: "errors.generic" };
  if (data) revalidatePath(`/app/kunden/${data.client_id}`);
  return { ok: true };
}

// ---------------- M14 Antwortzeit-Versprechen ----------------

export async function saveReplyPromiseAction(hours: unknown): Promise<Result> {
  const { membership } = await requirePermission("organization.manage");
  const p = z.number().int().refine((h) => h === 0 || (REPLY_PROMISE_HOURS as readonly number[]).includes(h)).safeParse(hours);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("messaging_settings")
    .upsert({ organization_id: membership.organizationId, reply_promise_hours: p.data === 0 ? null : p.data }, { onConflict: "organization_id" });
  if (error) return { ok: false, error: "errors.generic" };
  revalidatePath("/app/nachrichten");
  revalidatePath("/app/nachrichten/einstellungen");
  return { ok: true };
}

/** Kalender-Abo: neuen geheimen Link erzeugen (alter wird ungültig). Der Klartext wird nur einmal zurückgegeben. */
export async function createCalendarFeedAction(): Promise<{ ok: true; token: string } | { ok: false; error: string }> {
  const user = await requireUser();
  if (!rateLimit(`calfeed:${user.id}`, 10, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("calendar_feed_create");
  if (error || !data) return { ok: false, error: "errors.generic" };
  return { ok: true, token: data };
}

export async function deleteCalendarFeedAction(): Promise<Result> {
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc("calendar_feed_delete");
  if (error) return { ok: false, error: "errors.generic" };
  revalidatePath("/app/kalender");
  revalidatePath("/kunde/kalender");
  return { ok: true };
}
