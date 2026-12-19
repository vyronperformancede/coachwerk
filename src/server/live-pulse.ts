"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";

export interface LivePulse { bpm: number; measuredAt: string; minutes: number | null }

/** Live-Puls (Apple Watch) eines Kunden für den Coach; nur mit Freigabe der Erholungsdaten (RLS), nur frische Werte. */
export async function loadLivePulseAction(clientId: string): Promise<LivePulse | null> {
  await requireStaff();
  if (!z.string().uuid().safeParse(clientId).success) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("live_pulse").select("bpm, measured_at, started_at, ended_at").eq("client_id", clientId).maybeSingle();
  if (!data || data.ended_at || Date.now() - Date.parse(data.measured_at) > 90_000) return null;
  return { bpm: data.bpm, measuredAt: data.measured_at, minutes: data.started_at ? Math.max(0, Math.round((Date.now() - Date.parse(data.started_at)) / 60_000)) : null };
}
