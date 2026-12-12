import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { isSuperAdmin } from "@/server/auth";
import type { HelpArea } from "@/content/help";

/**
 * Darf die aktuelle Person den Admin-Teil der Hilfe sehen? Nur Plattform-Admins mit abgeschlossener
 * Zwei-Faktor-Anmeldung (wie der Admin-Bereich selbst). Selbst-Tracker- und Coach-Hilfe sind öffentlich.
 */
export const canSeeAdminHelp = cache(async () => {
  if (!(await isSuperAdmin())) return false;
  const supabase = await createClient();
  const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  return data?.currentLevel === "aal2";
});

export async function canSeeHelpArea(area: HelpArea) {
  return area === "admin" ? canSeeAdminHelp() : true;
}
