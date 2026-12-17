import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getLocale } from "@/i18n/server";
import { translateSnapshotNames } from "@/server/exercise-names";
import { publicEnv } from "@/lib/env";
import { getProfile } from "@/server/auth";
import { loadOrgTz } from "@/server/calendar";
import { isoDateInTz } from "@/lib/training-schedule";
import { requestTime } from "@/lib/time";
import { toYearValues, type YearValues } from "@/lib/progress/year-review";
import type { UnitSystem } from "@/lib/progress/series";

export interface YearReview {
  year: number;
  values: YearValues;
  unitSystem: UnitSystem;
  firstName: string | null;
  /** Link auf der Karte: Empfehlungslink (Selbst-Tracker) oder Startseite */
  link: string;
}

/** Heutiges Datum in der Zeitzone der Organisation (für Jahresauswahl und Hinweis). */
export async function reviewToday(orgId: string): Promise<string> {
  return isoDateInTz(new Date(requestTime()), await loadOrgTz(orgId));
}

/** Jahreswerte der angemeldeten Person – serverseitig aus den eigenen Daten berechnet (Datenbankfunktion). */
export async function loadYearReview(opts: { clientId: string; personal: boolean; year: number }): Promise<YearReview> {
  const supabase = await createClient();
  const [{ data, error }, profile, code] = await Promise.all([
    supabase.rpc("year_in_review", { p_client: opts.clientId, p_year: opts.year }),
    getProfile(),
    opts.personal ? supabase.rpc("my_referral_code").then((r) => r.data ?? null, () => null) : Promise.resolve(null),
  ]);
  if (error) throw new Error("year_in_review_failed");
  const values = toYearValues(data ?? []);
  const top = values.top_exercise;
  if (top?.label) top.label = (await translateSnapshotNames([top.label], await getLocale()))(top.label);
  const base = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  return {
    year: opts.year,
    values,
    unitSystem: (profile?.unit_system as UnitSystem) ?? "metric",
    firstName: (profile?.full_name ?? "").trim().split(/\s+/)[0] || null,
    link: code ? `${base}/e/${code}` : base,
  };
}
