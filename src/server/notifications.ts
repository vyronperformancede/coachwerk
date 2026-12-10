import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export const loadUnreadNotificationCount = cache(async () => {
  const supabase = await createClient();
  const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
  return count ?? 0;
});

export async function loadNotifications(limit = 100) {
  const supabase = await createClient();
  const { data } = await supabase.from("notifications").select("id, category, type_key, params, link, read_at, created_at")
    .order("created_at", { ascending: false }).limit(limit);
  return data ?? [];
}
