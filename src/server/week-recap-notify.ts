import "server-only";
import { createServiceClient } from "@/lib/supabase/server";
import { isoDateInTz } from "@/lib/training-schedule";
import { addDays } from "@/lib/habits";
import { weekRecapDue } from "@/lib/progress/week-recap";

/**
 * Systemjob: montags ab 9 Uhr (Zeitzone der Organisation) bekommen Kunden und Selbst-Tracker, die in der
 * Vorwoche mindestens ein Training abgeschlossen haben, den Hinweis „Dein Wochen-Video ist fertig“.
 * Einmal je Person und Woche (dedupe_key), Push nur nach den eigenen Benachrichtigungs-Einstellungen
 * (Kategorie „Training“). Die Benachrichtigung enthält keine Werte, nur den Link.
 */
export async function notifyWeekRecaps(limit = 2000): Promise<number> {
  const now = new Date();
  // Montag bis Mittwoch in irgendeiner Zeitzone liegt in UTC zwischen Sonntag und Donnerstag
  if ([5, 6].includes(now.getUTCDay())) return 0;
  const db = createServiceClient();
  // Breites Fenster (UTC), genaue Woche je Zeitzone unten
  const from = new Date(now.getTime() - 11 * 86_400_000).toISOString();
  const to = now.toISOString();
  const { data, error } = await db.from("workout_sessions")
    .select("client_id, finished_at, clients!inner(user_id, organization_id, organizations!inner(timezone))")
    .eq("status", "completed").gte("finished_at", from).lt("finished_at", to).not("clients.user_id", "is", null).limit(limit * 5);
  if (error) throw new Error("week_recap_query");

  type Row = { client_id: string; finished_at: string | null; clients: { user_id: string | null; organization_id: string; organizations: { timezone: string | null } | null } | null };
  const targets = new Map<string, { user: string; org: string; monday: string }>();
  for (const r of (data ?? []) as unknown as Row[]) {
    if (!r.finished_at || !r.clients?.user_id) continue;
    const tz = r.clients.organizations?.timezone || "Europe/Berlin";
    const local = isoDateInTz(now, tz);
    const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: tz }).format(now));
    const monday = weekRecapDue(local, hour);
    if (!monday) continue;
    const d = isoDateInTz(new Date(r.finished_at), tz);
    if (d < monday || d > addDays(monday, 6)) continue;
    targets.set(`${r.clients.user_id}:${r.clients.organization_id}`, { user: r.clients.user_id, org: r.clients.organization_id, monday });
    if (targets.size >= limit) break;
  }
  if (!targets.size) return 0;
  const rows = [...targets.values()].map((x) => ({
    user_id: x.user, organization_id: x.org, category: "training", type_key: "week_recap.ready", params: {},
    link: `/kunde/wochenvideo?woche=${x.monday}`, dedupe_key: `week_recap:${x.org}:${x.monday}`,
  }));
  let created = 0;
  for (let i = 0; i < rows.length; i += 500) {
    const { data: ins, error: e } = await db.from("notifications").upsert(rows.slice(i, i + 500), { onConflict: "user_id,dedupe_key", ignoreDuplicates: true }).select("id");
    if (e) throw new Error("week_recap_insert");
    created += ins?.length ?? 0;
  }
  return created;
}
