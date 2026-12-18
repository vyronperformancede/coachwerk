import "server-only";
import { createClient } from "@/lib/supabase/server";
import { requestTime } from "@/lib/time";
import { realMinutesPerClient } from "@/lib/coach-tools/package-price";

/** M15: echte Betreuungszeit der angemeldeten Person aus den letzten 30 Tagen (nur eigene Aktivität, per RLS). */
export async function loadRealMinutes(userId: string, memberId: string) {
  const supabase = await createClient();
  const now = requestTime();
  const since = new Date(now - 30 * 86_400_000).toISOString();
  const [msgs, reviews, versions, appts, clients] = await Promise.all([
    supabase.from("messages").select("id", { count: "exact", head: true }).eq("sender_id", userId).gte("created_at", since).is("deleted_at", null),
    supabase.from("checkins").select("id", { count: "exact", head: true }).eq("reviewed_by", userId).gte("reviewed_at", since),
    supabase.from("workout_program_versions").select("id", { count: "exact", head: true }).eq("created_by", userId).gte("published_at", since),
    supabase.from("appointments").select("starts_at, ends_at").eq("host_user_id", userId).gte("starts_at", since).lte("starts_at", new Date(now).toISOString())
      .in("status", ["scheduled", "completed"]).limit(500),
    supabase.from("coach_client_assignments").select("client_id, clients!inner(status)", { count: "exact", head: true }).eq("member_id", memberId).eq("clients.status", "active"),
  ]);
  const appointmentMinutes = (appts.data ?? []).reduce((s, a) => s + Math.max(0, (Date.parse(a.ends_at) - Date.parse(a.starts_at)) / 60_000), 0);
  return realMinutesPerClient({
    messages: msgs.count ?? 0, checkinReviews: reviews.count ?? 0, planVersions: versions.count ?? 0,
    appointmentMinutes: Math.round(appointmentMinutes), clients: clients.count ?? 0,
  });
}
