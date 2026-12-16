import "server-only";
import { createClient } from "@/lib/supabase/server";
import { loadOrgTz } from "@/server/calendar";
import { dayInTz } from "@/lib/calendar";
import { requestTime } from "@/lib/time";
import { compareChurn, scoreChurn, type ChurnResult } from "@/lib/churn-radar";
import { isLocale, type Locale } from "@/i18n/config";

export type RadarEntry = ChurnResult & {
  clientId: string;
  firstName: string;
  name: string;
  hasAccount: boolean;
  locale: Locale | null;
  lastStaffMessageAt: string | null;
};

/** Alle aktiven Kunden der Organisation mit Bewertung, sortiert nach Dringlichkeit (RLS begrenzt auf sichtbare Kunden). */
export async function loadChurnRadar(orgId: string): Promise<RadarEntry[]> {
  const supabase = await createClient();
  const [{ data }, tz] = await Promise.all([supabase.rpc("client_churn_signals", { p_org: orgId }), loadOrgTz(orgId)]);
  const now = requestTime();
  const today = dayInTz(new Date(now), tz);
  return (data ?? [])
    .map((r) => ({
      ...scoreChurn(r, now, today),
      clientId: r.client_id,
      firstName: r.first_name,
      name: `${r.first_name} ${r.last_name ?? ""}`.trim(),
      hasAccount: r.has_account,
      locale: isLocale(r.client_locale) ? r.client_locale : null,
      lastStaffMessageAt: r.last_staff_message_at,
    }))
    .sort((a, b) => compareChurn(a, b) || a.name.localeCompare(b.name));
}
