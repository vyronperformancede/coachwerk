"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { requireClient, requirePermission, requireStaff } from "@/server/auth";
import { demoBlocked } from "@/server/demo";
import { getT } from "@/i18n/server";
import { rateLimit } from "@/lib/rate-limit";
import { isProhibitedRequest, pseudonymize, restore } from "@/lib/ai/guard";
import {
  buildChatReplyContext, chatReplySystemPrompt, hasClientMessage, historyText, normalizeChatReply, pickSamples, trimHistory,
  type ChatLine, type ChatReplySuggestions,
} from "@/lib/ai/chat-reply-prompt";
import { generateChatReplies } from "@/server/ai";
import { chatReplyOrgState } from "@/server/chat-reply";
import { loadConversation, loadMessages, loadSnippets } from "@/server/messaging";
import type { ActionState } from "@/lib/action-state";

export type ChatReplyResult = ({ ok: true } & ChatReplySuggestions) | { ok: false; error: string };

/** Wie viele eigene Nachrichten nach Stilbeispielen durchsucht werden (neueste zuerst). */
const SAMPLE_SCAN = 300;

/**
 * Drei Antwortvorschläge im Stil des Coaches für einen Direktchat mit einem Kunden.
 * Es wird nichts gespeichert oder gesendet; der Coach übernimmt einen Vorschlag ins Eingabefeld und sendet selbst.
 */
export async function suggestChatRepliesAction(conversationId: string): Promise<ChatReplyResult> {
  const demo = await demoBlocked();
  if (demo) return demo;
  const { membership, user } = await requirePermission("messages.use");
  if (!z.string().uuid().safeParse(conversationId).success) return { ok: false, error: "errors.validation" };
  const orgId = membership.organizationId;

  // 1. Anbieter, Schalter, Tarif, Testzeitraum, Aktivierung der Organisation
  const state = await chatReplyOrgState(orgId);
  if (state === "org_disabled") return { ok: false, error: "chatReply.errors.orgDisabled" };
  if (state !== "ready") return { ok: false, error: "chatReply.errors.unavailable" };

  // 2. Unterhaltung (RLS): nur Direktchats mit einem Kunden, in denen die Person Mitglied ist
  const conversation = await loadConversation(conversationId, user.id);
  if (!conversation || conversation.organizationId !== orgId || conversation.kind !== "direct" || !conversation.clientId || !conversation.canPost) {
    return { ok: false, error: "errors.forbidden" };
  }
  if (!conversation.members.some((m) => m.userId === user.id)) return { ok: false, error: "errors.forbidden" };
  const clientId = conversation.clientId;
  const supabase = await createClient();
  const { data: consentedNow, error: consentError } = await supabase.rpc("chat_reply_consented_clients", { p_clients: [clientId] });
  if (consentError) return { ok: false, error: "errors.forbidden" };
  if (!(consentedNow ?? []).includes(clientId)) return { ok: false, error: "chatReply.errors.noConsent" };

  if (!rateLimit(`ai-chat:${user.id}`, 10, 60_000)) return { ok: false, error: "errors.rateLimited" };

  // 3. Verlauf (nur Text; Anhänge nur als Art, nie Inhalt)
  const clientUserIds = new Set(conversation.members.filter((m) => m.clientId).map((m) => m.userId));
  const { messages } = await loadMessages(conversationId);
  const history = trimHistory(messages.filter((m) => !m.deletedAt).map((m): ChatLine => ({
    role: m.senderId === user.id ? "coach" : m.senderId && clientUserIds.has(m.senderId) ? "client" : "team",
    kind: m.kind, text: m.body, at: m.createdAt,
  })));
  if (!hasClientMessage(history)) return { ok: false, error: "chatReply.errors.noClientMessage" };
  if (isProhibitedRequest(historyText(history))) return { ok: false, error: "chatReply.errors.prohibited" };

  // 4. Stil: Stil-Hinweise, eigene Textbausteine, eigene Nachrichten aus Chats mit einwilligenden Kunden
  const [{ data: style }, snippets, { data: own }] = await Promise.all([
    supabase.from("coach_reply_styles").select("notes").eq("organization_id", orgId).eq("user_id", user.id).maybeSingle(),
    loadSnippets(),
    supabase.from("messages").select("body, conversation_id, conversations!inner(kind, client_id)")
      .eq("sender_id", user.id).eq("kind", "text").is("deleted_at", null).neq("conversation_id", conversationId)
      .eq("conversations.kind", "direct").not("conversations.client_id", "is", null)
      .order("created_at", { ascending: false }).limit(SAMPLE_SCAN),
  ]);
  const ownRows = (own ?? []).map((r) => ({ body: r.body, clientId: (r.conversations as { client_id: string | null } | null)?.client_id ?? null }));
  const candidateClients = [...new Set(ownRows.map((r) => r.clientId).filter((c): c is string => !!c))];
  const { data: consentedOthers } = candidateClients.length
    ? await supabase.rpc("chat_reply_consented_clients", { p_clients: candidateClients })
    : { data: [] as string[] };
  const okClients = new Set(consentedOthers ?? []);
  const ownSnippets = [...snippets].sort((a, b) => Number(b.owner_id === user.id) - Number(a.owner_id === user.id)).map((s) => s.body).slice(0, 10);
  const samples = pickSamples([...ownSnippets, ...ownRows.filter((r) => r.clientId && okClients.has(r.clientId)).map((r) => r.body)]);

  // 5. Pseudonymisierung: Namen des aktuellen und aller Kunden aus den Stilbeispielen, Kontaktdaten
  const nameClientIds = [...new Set([clientId, ...ownRows.filter((r) => r.clientId && okClients.has(r.clientId)).map((r) => r.clientId!)])];
  const { data: people } = await supabase.from("clients").select("id, first_name, last_name, email, phone").in("id", nameClientIds);
  const current = (people ?? []).find((p) => p.id === clientId);
  const names = (people ?? []).flatMap((p) => [p.first_name, p.last_name, p.last_name ? `${p.first_name} ${p.last_name}` : null]).filter((n): n is string => !!n);
  const { locale } = await getT();
  const context = buildChatReplyContext({ locale, addressName: current?.first_name ?? null, styleNotes: style?.notes ?? null, samples, history });
  let pseudo = pseudonymize(context, names);
  for (const extra of (people ?? []).flatMap((p) => [p.email, p.phone])) {
    if (extra && extra.length >= 4) pseudo = { text: pseudo.text.split(extra).join("[KONTAKT]"), map: pseudo.map };
  }

  // 6. Kontingent (zählt nur Funktion + Zeitpunkt, keine Inhalte)
  const { data: allowed, error: quotaError } = await createServiceClient().rpc("ai_consume_quota", { p_org: orgId, p_feature: "message_draft" });
  if (quotaError) return { ok: false, error: "errors.generic" };
  if (!allowed) return { ok: false, error: "chatReply.errors.quota" };

  const res = await generateChatReplies(chatReplySystemPrompt(locale), pseudo.text);
  if (!res.ok) return { ok: false, error: res.error === "refused" ? "chatReply.errors.refused" : "chatReply.errors.provider" };
  const out = normalizeChatReply(res.data, (s) => restore(s, pseudo.map, current?.first_name));
  if (!out.suggestions.length) return { ok: false, error: "chatReply.errors.provider" };
  return { ok: true, ...out };
}

/** Aktivierung/Deaktivierung durch die Organisation (Inhaber/Admin) mit Bestätigung der Hinweise. */
export async function setOrgChatReplyAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership, user, permissions } = await requireStaff();
  if (!permissions.has("organization.manage")) return { error: "errors.forbidden" };
  const parsed = z.object({ enabled: z.enum(["0", "1"]), accept: z.literal("on").optional() }).safeParse({
    enabled: form.get("enabled"), accept: form.get("accept") ?? undefined,
  });
  if (!parsed.success) return { error: "errors.validation" };
  const enabled = parsed.data.enabled === "1";
  if (enabled && parsed.data.accept !== "on") return { error: "ai.settings.acceptRequired" };
  const state = await chatReplyOrgState(membership.organizationId);
  if (enabled && state !== "org_disabled" && state !== "ready") return { error: "chatReply.errors.unavailable" };
  const supabase = await createClient();
  const { data: existing } = await supabase.from("organization_ai_settings").select("organization_id").eq("organization_id", membership.organizationId).maybeSingle();
  const row = { chat_replies_enabled: enabled, changed_by: user.id, changed_at: new Date().toISOString() };
  const { error } = existing
    ? await supabase.from("organization_ai_settings").update(row).eq("organization_id", membership.organizationId)
    : await supabase.from("organization_ai_settings").insert({ organization_id: membership.organizationId, ...row });
  if (error) return { error: "errors.generic" };
  revalidatePath("/app/nachrichten", "layout");
  return { ok: true };
}

/** Eigene Stil-Hinweise speichern (optional; leer = nur aus Beispielen lernen). */
export async function saveReplyStyleAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership, user } = await requirePermission("messages.use");
  const parsed = z.object({ notes: z.string().trim().max(1000) }).safeParse({ notes: form.get("notes") ?? "" });
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("coach_reply_styles").upsert({
    organization_id: membership.organizationId, user_id: user.id, notes: parsed.data.notes,
  });
  if (error) return { error: "errors.generic" };
  revalidatePath("/app/nachrichten/einstellungen");
  return { ok: true };
}

/** Einwilligung des Kunden (freiwillig, jederzeit in den Einstellungen widerrufbar). */
export async function grantChatReplyConsentAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { user } = await requireClient();
  if (form.get("accept") !== "on") return { error: "ai.consent.acceptRequired" };
  const supabase = await createClient();
  const { data: doc } = await supabase.from("consent_documents").select("id").is("organization_id", null).eq("kind", "ai_chat_reply")
    .not("published_at", "is", null).order("version", { ascending: false }).limit(1).maybeSingle();
  if (!doc) return { error: "errors.generic" };
  const { error } = await supabase.from("consent_records").insert({ user_id: user.id, organization_id: null, consent_document_id: doc.id, granted: true, source: "web" });
  if (error) return { error: "errors.generic" };
  revalidatePath("/kunde/einstellungen");
  return { ok: true };
}
