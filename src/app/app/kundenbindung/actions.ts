"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { getT } from "@/i18n/server";
import type { ActionState } from "@/lib/action-state";
import type { Json } from "@/lib/supabase/database.types";
import { presetQuestions, SURVEY_KINDS } from "@/lib/surveys";
import { rateLimit } from "@/lib/rate-limit";
import { randomUUID } from "node:crypto";

const uuid = z.string().uuid();

export async function createSurveyAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership, user } = await requirePermission("clients.manage");
  const parsed = z.object({ kind: z.enum(SURVEY_KINDS), title: z.string().trim().min(1).max(160), intro: z.string().trim().max(2000).optional() }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const { t } = await getT();
  const reasons = ["price", "time", "goal", "results", "coach", "other"].map((k) => t(`retention.reasons.${k}` as never));
  const questions = presetQuestions(parsed.data.kind, (k) => t(`retention.questions.${k}` as never), reasons);
  const supabase = await createClient();
  const { error } = await supabase.from("surveys").insert({
    organization_id: membership.organizationId, kind: parsed.data.kind, title: parsed.data.title, intro: parsed.data.intro || null,
    questions: questions as unknown as NonNullable<Json>, created_by: user.id,
  });
  if (error) return { error: "errors.forbidden" };
  revalidatePath("/app/kundenbindung");
  return { ok: true, message: "retention.surveyCreated" };
}

export async function setSurveyStatusAction(form: FormData) {
  await requirePermission("clients.manage");
  const supabase = await createClient();
  await supabase.from("surveys").update({ status: z.enum(["active", "closed"]).parse(form.get("status")) }).eq("id", uuid.parse(form.get("id")));
  revalidatePath("/app/kundenbindung");
}

export async function sendSurveyAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await requirePermission("clients.manage");
  const parsed = z.object({ surveyId: uuid, clientIds: z.array(uuid).min(1).max(500) }).safeParse({ surveyId: form.get("surveyId"), clientIds: form.getAll("clientIds") });
  if (!parsed.success) return { error: "retention.chooseClients" };
  const supabase = await createClient();
  let sent = 0;
  for (const clientId of parsed.data.clientIds) {
    // Freiwillig und ohne Druck: keine erneute Anfrage, solange eine offen ist
    const { count } = await supabase.from("survey_requests").select("id", { count: "exact", head: true })
      .eq("survey_id", parsed.data.surveyId).eq("client_id", clientId).is("responded_at", null).is("declined_at", null);
    if (count) continue;
    const { error } = await supabase.from("survey_requests").insert({ organization_id: membership.organizationId, survey_id: parsed.data.surveyId, client_id: clientId, questions: [], title: "-" });
    if (!error) sent++;
  }
  revalidatePath("/app/kundenbindung");
  return { ok: true, message: "retention.sent", data: { count: String(sent) } };
}

export async function createRetentionTaskAction(form: FormData) {
  const { membership, user } = await requirePermission("clients.manage");
  const clientId = uuid.parse(form.get("clientId"));
  const title = z.string().trim().min(1).max(200).parse(form.get("title"));
  const due = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).parse(form.get("due"));
  const supabase = await createClient();
  await supabase.from("tasks").insert({ organization_id: membership.organizationId, client_id: clientId, assignee_user_id: user.id, created_by: user.id, audience: "team", title, due_at: `${due}T09:00:00Z`, source_type: "retention" });
  await supabase.from("clients").update({ follow_up_at: due }).eq("id", clientId);
  revalidatePath("/app/kundenbindung");
}

/** Abbruch-Radar: vorgeschlagene (vom Coach bearbeitete) Nachricht in den Direktchat des Kunden senden. */
export async function sendRadarMessageAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { user } = await requirePermission("messages.use");
  const parsed = z.object({ clientId: uuid, body: z.string().trim().min(1).max(4000) }).safeParse({ clientId: form.get("clientId"), body: form.get("body") });
  if (!parsed.success) return { error: "errors.validation" };
  if (!rateLimit(`msg:${user.id}`, 60, 60_000)) return { error: "errors.rateLimited" };
  const supabase = await createClient();
  const { data: conversationId, error: convError } = await supabase.rpc("ensure_direct_conversation", { p_client: parsed.data.clientId });
  if (convError || !conversationId) return { error: convError?.message.includes("client_no_account") ? "messages.errors.noAccount" : "errors.forbidden" };
  const { data: conv } = await supabase.from("conversations").select("organization_id").eq("id", conversationId).maybeSingle();
  if (!conv) return { error: "errors.forbidden" };
  const { error } = await supabase.from("messages").insert({
    id: randomUUID(), conversation_id: conversationId, organization_id: conv.organization_id, sender_id: user.id, kind: "text", body: parsed.data.body,
  });
  if (error) return { error: "errors.forbidden" };
  revalidatePath("/app/kundenbindung");
  revalidatePath("/app");
  revalidatePath(`/app/nachrichten/${conversationId}`);
  return { ok: true, message: "churnRadar.sent" };
}
