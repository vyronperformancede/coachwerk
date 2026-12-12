import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Locale } from "@/i18n/config";

/**
 * Führt die Sprache in user_metadata.locale nach. Supabase Auth wählt damit die Sprache seiner E-Mails
 * (Passwort zurücksetzen, E-Mail ändern usw.; Vorlagen aus scripts/auth-email-templates.mjs).
 * Nur für den angemeldeten Nutzer selbst; ein Fehler bricht die eigentliche Aktion nicht ab.
 */
export async function syncAuthLocale(supabase: SupabaseClient, locale: Locale, current?: unknown) {
  if (current === locale) return;
  try {
    await supabase.auth.updateUser({ data: { locale } });
  } catch {
    // Profil und Cookie sind bereits gespeichert; Mails fallen dann auf die zuletzt gespeicherte Sprache zurück
  }
}
