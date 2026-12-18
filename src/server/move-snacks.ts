import "server-only";
import { createServiceClient } from "@/lib/supabase/server";
import { isoDateInTz } from "@/lib/training-schedule";
import { dueSnackSlot } from "@/lib/everyday/everyday";

/**
 * Systemjob (M10): Bewegungs-Snacks. Wer Erinnerungen eingeschaltet hat, bekommt im eingestellten Takt
 * während der Arbeitszeit (Zeitzone der Organisation) einen Hinweis. Einmal je Takt (dedupe_key),
 * Push nach den eigenen Benachrichtigungs-Einstellungen (Kategorie „Training“). Ohne Werte, nur der Link.
 */
export async function notifyMoveSnacks(limit = 5000): Promise<number> {
  const db = createServiceClient();
  const { data, error } = await db.from("move_snack_settings")
    .select("client_id, organization_id, enabled, from_hour, to_hour, every_min, weekdays_only, clients!inner(user_id, organizations!inner(timezone))")
    .eq("enabled", true).not("clients.user_id", "is", null).limit(limit);
  if (error) throw new Error("move_snack_query");
  type Row = { client_id: string; organization_id: string; enabled: boolean; from_hour: number; to_hour: number; every_min: number; weekdays_only: boolean;
    clients: { user_id: string | null; organizations: { timezone: string | null } | null } | null };
  const now = new Date();
  const rows = [];
  for (const r of (data ?? []) as unknown as Row[]) {
    if (!r.clients?.user_id) continue;
    const tz = r.clients.organizations?.timezone || "Europe/Berlin";
    const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: tz })
      .formatToParts(now).map((p) => [p.type, p.value]));
    const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.weekday);
    const slot = dueSnackSlot(r, weekday, Number(parts.hour), Number(parts.minute));
    if (slot == null) continue;
    const day = isoDateInTz(now, tz);
    rows.push({ user_id: r.clients.user_id, organization_id: r.organization_id, category: "training", type_key: "move_snack.due", params: {},
      link: "/kunde/alltag?snack=1", dedupe_key: `move_snack:${r.client_id}:${day}:${slot}` });
  }
  let created = 0;
  for (let i = 0; i < rows.length; i += 500) {
    const { data: ins, error: e } = await db.from("notifications").upsert(rows.slice(i, i + 500), { onConflict: "user_id,dedupe_key", ignoreDuplicates: true }).select("id");
    if (e) throw new Error("move_snack_insert");
    created += ins?.length ?? 0;
  }
  return created;
}
