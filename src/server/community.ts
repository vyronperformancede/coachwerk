import "server-only";
import { createClient } from "@/lib/supabase/server";
import { summarizeReactions } from "@/lib/community";

export interface FeedComment { id: string; author_id: string | null; author_name: string; author_is_staff: boolean; body: string; hidden_at: string | null; created_at: string }
export interface FeedPost {
  id: string; author_id: string | null; author_name: string; author_is_staff: boolean; body: string; pinned: boolean;
  hidden_at: string | null; edited_at: string | null; created_at: string; comments: FeedComment[];
  reactions: ReturnType<typeof summarizeReactions> extends Map<string, infer V> ? V | undefined : never;
}

/** Feed eines Bereichs (RLS filtert: ausgeblendete Inhalte sehen nur Autor und Moderation). */
export async function loadFeed(spaceId: string, userId: string, limit = 50): Promise<FeedPost[]> {
  const supabase = await createClient();
  const { data: posts } = await supabase.from("community_posts")
    .select("id, author_id, author_name, author_is_staff, body, pinned, hidden_at, edited_at, created_at")
    .eq("space_id", spaceId).order("pinned", { ascending: false }).order("created_at", { ascending: false }).limit(limit);
  const ids = (posts ?? []).map((p) => p.id);
  if (!ids.length) return [];
  const [{ data: comments }, { data: reactions }] = await Promise.all([
    supabase.from("community_comments").select("id, post_id, author_id, author_name, author_is_staff, body, hidden_at, created_at").in("post_id", ids).order("created_at").limit(1000),
    supabase.from("community_reactions").select("post_id, user_id, kind").in("post_id", ids).limit(5000),
  ]);
  const summary = summarizeReactions(reactions ?? [], userId);
  return (posts ?? []).map((p) => ({
    ...p,
    comments: (comments ?? []).filter((c) => c.post_id === p.id),
    reactions: summary.get(p.id),
  }));
}
