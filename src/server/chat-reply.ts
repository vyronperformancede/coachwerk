import "server-only";
import { createClient } from "@/lib/supabase/server";
import { aiStatus } from "@/server/ai";

/**
 * Status „KI-Antwortvorschläge im Chat“ für eine Organisation (aus Sicht eines Teammitglieds).
 * - off: Anbieter, globaler Schalter oder Tarif fehlen (Funktion unsichtbar)
 * - trial: im Testzeitraum gesperrt
 * - org_disabled: im Tarif enthalten, aber von der Organisation noch nicht aktiviert
 * - ready: nutzbar (je Kunde zusätzlich Einwilligung nötig)
 */
export type ChatReplyOrgState = "off" | "trial" | "org_disabled" | "ready";

export async function chatReplyOrgState(organizationId: string): Promise<ChatReplyOrgState> {
  if (!aiStatus().available) return "off";
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("chat_reply_status", { p_org: organizationId });
  if (error || !data) return "off";
  return (["off", "trial", "org_disabled", "ready"] as const).includes(data as ChatReplyOrgState) ? (data as ChatReplyOrgState) : "off";
}

/** Zustand im Chat-Fenster: null = Funktion ausblenden. */
export async function chatReplyChatState(organizationId: string, clientId: string | null): Promise<"ready" | "no_consent" | null> {
  if (!clientId || (await chatReplyOrgState(organizationId)) !== "ready") return null;
  const supabase = await createClient();
  const { data } = await supabase.rpc("chat_reply_consented_clients", { p_clients: [clientId] });
  return (data ?? []).includes(clientId) ? "ready" : "no_consent";
}

/** Für Kunden: wird um Einwilligung gebeten, und liegt sie schon vor? */
export async function chatReplyConsentOffer(organizationId: string): Promise<{ offered: boolean; consent: boolean }> {
  if (!aiStatus().available) return { offered: false, consent: false };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_chat_reply_consent_offer", { p_org: organizationId });
  if (error || !data) return { offered: false, consent: false };
  const s = data as { offered?: boolean; consent?: boolean };
  return { offered: Boolean(s.offered), consent: Boolean(s.consent) };
}

/** Eigene Stil-Hinweise (nur die angemeldete Person, RLS). */
export async function loadMyReplyStyle(organizationId: string, userId: string): Promise<string> {
  const supabase = await createClient();
  const { data } = await supabase.from("coach_reply_styles").select("notes").eq("organization_id", organizationId).eq("user_id", userId).maybeSingle();
  return data?.notes ?? "";
}
