"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { rateLimit } from "@/lib/rate-limit";
import { liveSyncSchema } from "@/lib/validation/live";
import type { ActionState } from "@/lib/action-state";

/** Neue Live-Einheit anlegen: Athleten werden geprüft (Zugriff + training.manage) und je eine Workout-Session erzeugt. */
export async function startLiveSessionAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership, user } = await requirePermission("training.manage");
  const parsed = z.object({
    title: z.string().trim().min(1).max(120),
    clients: z.array(z.string().uuid()).min(1).max(10),
    group_id: z.union([z.literal(""), z.string().uuid()]),
  }).safeParse({ title: form.get("title"), clients: [...new Set(form.getAll("clients"))], group_id: form.get("group_id") ?? "" });
  if (!parsed.success) return { error: parsed.error.issues.some((i) => i.path[0] === "clients") ? "live.errors.athletes" : "errors.validation" };
  const supabase = await createClient();
  const { data: clients } = await supabase.from("clients").select("id, first_name").in("id", parsed.data.clients).eq("organization_id", membership.organizationId);
  if ((clients ?? []).length !== parsed.data.clients.length) return { error: "errors.forbidden" };
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const { error } = await supabase.from("live_sessions").insert({
    id, organization_id: membership.organizationId, coach_user_id: user.id, title: parsed.data.title, group_id: parsed.data.group_id || null, started_at: now,
  });
  if (error) return { error: "errors.generic" };
  const { error: sErr } = await supabase.from("workout_sessions").insert(parsed.data.clients.map((c) => ({
    id: crypto.randomUUID(), organization_id: membership.organizationId, client_id: c, live_session_id: id, title: parsed.data.title, status: "in_progress" as const, started_at: now,
  })));
  if (sErr) {
    await supabase.from("live_sessions").update({ status: "abandoned", finished_at: now }).eq("id", id);
    return { error: sErr.code === "42501" ? "errors.forbidden" : "errors.generic" };
  }
  revalidatePath("/app/live");
  redirect(`/app/live/${id}`);
}

export type LiveSyncResult = { ok: true } | { ok: false; error: string };

/** Idempotenter Sync des gesamten Live-Stands (offline erfasst möglich). RLS prüft je Athlet die Berechtigung. */
export async function syncLiveSessionAction(payload: unknown): Promise<LiveSyncResult> {
  const { membership, user } = await requirePermission("training.manage");
  if (!rateLimit(`live:${user.id}`, 240, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const parsed = liveSyncSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "errors.validation" };
  const { live, athletes } = parsed.data;
  const supabase = await createClient();
  const org = membership.organizationId;
  const { data: existing } = await supabase.from("live_sessions").select("id").eq("id", live.id).eq("organization_id", org).maybeSingle();
  if (!existing) return { ok: false, error: "errors.forbidden" };
  const { error: lErr } = await supabase.from("live_sessions").update({ title: live.title, status: live.status, finished_at: live.finished_at, notes: live.notes }).eq("id", live.id);
  if (lErr) return { ok: false, error: "errors.generic" };
  for (const a of athletes) {
    const { session, sets, deletedSetIds } = a.sync;
    // Nur Sessions dieser Live-Einheit; Plan-Referenzen nur, wenn sie zum Athleten gehören
    const { data: own } = await supabase.from("workout_sessions").select("id").eq("id", session.id).eq("client_id", a.client_id).eq("live_session_id", live.id).maybeSingle();
    if (!own) return { ok: false, error: "errors.forbidden" };
    let assignmentId = session.assignment_id;
    if (assignmentId) {
      const { data } = await supabase.from("program_assignments").select("id").eq("id", assignmentId).eq("client_id", a.client_id).maybeSingle();
      if (!data) assignmentId = null;
    }
    const { error } = await supabase.from("workout_sessions").update({
      assignment_id: assignmentId, workout_day_id: assignmentId ? session.workout_day_id : null, title: session.title, status: session.status,
      started_at: session.started_at, finished_at: session.finished_at, paused_seconds: session.paused_seconds,
      perceived_exertion: session.perceived_exertion, notes: session.notes,
    }).eq("id", session.id);
    if (error) return { ok: false, error: "errors.generic" };
    if (deletedSetIds.length) await supabase.from("workout_sets").delete().in("id", deletedSetIds).eq("session_id", session.id);
    if (sets.length) {
      const { error: setErr } = await supabase.from("workout_sets").upsert(
        sets.map((s) => ({ ...s, organization_id: org, client_id: a.client_id, session_id: session.id })), { onConflict: "id" });
      if (setErr) return { ok: false, error: "errors.generic" };
    }
  }
  if (live.status !== "in_progress") revalidatePath("/app/live");
  return { ok: true };
}
