import "server-only";
import { createClient } from "@/lib/supabase/server";
import { isDictationMode, type DictationMode } from "@/lib/dictation";

/** Diktat-Modus der Organisation (Standard: aus). */
export async function loadDictationMode(organizationId: string): Promise<DictationMode> {
  const supabase = await createClient();
  const { data } = await supabase.from("organization_ai_settings").select("dictation_mode").eq("organization_id", organizationId).maybeSingle();
  return isDictationMode(data?.dictation_mode) ? data.dictation_mode : "off";
}
