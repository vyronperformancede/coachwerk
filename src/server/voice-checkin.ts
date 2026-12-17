import "server-only";
import { createClient } from "@/lib/supabase/server";
import { aiStatus } from "@/server/ai";

/**
 * Status „Check-in per Sprache“ für eine Organisation (aus Sicht eines Teammitglieds).
 * - off: Anbieter, globaler Schalter oder Tarif fehlen (Funktion unsichtbar)
 * - trial: im Testzeitraum gesperrt
 * - org_disabled: im Tarif enthalten, aber von der Organisation noch nicht aktiviert
 * - ready: nutzbar (je Kunde zusätzlich Einwilligung nötig)
 */
export type VoiceOrgState = "off" | "trial" | "org_disabled" | "ready";

export async function voiceCheckinOrgState(organizationId: string): Promise<VoiceOrgState> {
  if (!aiStatus().available) return "off";
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("voice_checkin_status", { p_org: organizationId });
  if (error || !data) return "off";
  return (["off", "trial", "org_disabled", "ready"] as const).includes(data as VoiceOrgState) ? (data as VoiceOrgState) : "off";
}

/** Für Kunden: Bietet der Coach den Sprach-Check-in an, und liegt die Einwilligung vor? */
export async function voiceCheckinOffer(organizationId: string): Promise<{ offered: boolean; consent: boolean }> {
  if (!aiStatus().available) return { offered: false, consent: false };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_voice_checkin_offer", { p_org: organizationId });
  if (error || !data) return { offered: false, consent: false };
  const s = data as { offered?: boolean; consent?: boolean };
  return { offered: Boolean(s.offered), consent: Boolean(s.consent) };
}

export interface VoiceNote { transcript: string; summary: string; points: string[]; filledKeys: string[]; updatedAt: string }

/** Text und Zusammenfassung zu einem Check-in (RLS: Kunde selbst; Team erst nach dem Einreichen). */
export async function loadVoiceNote(checkinId: string): Promise<VoiceNote | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("checkin_voice_notes").select("transcript, summary, points, filled_keys, updated_at").eq("checkin_id", checkinId).maybeSingle();
  return data ? { transcript: data.transcript, summary: data.summary, points: data.points ?? [], filledKeys: data.filled_keys ?? [], updatedAt: data.updated_at } : null;
}
