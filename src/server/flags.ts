import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

/** Aktive globale Schalter (feature_flags; für angemeldete Nutzer lesbar). */
export const loadEnabledFlags = cache(async (): Promise<Set<string>> => {
  const supabase = await createClient();
  const { data } = await supabase.from("feature_flags").select("key").eq("enabled", true);
  return new Set((data ?? []).map((f) => f.key));
});
