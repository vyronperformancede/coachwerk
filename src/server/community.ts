import "server-only";
import { createClient } from "@/lib/supabase/server";
import { COMMUNITY_MEDIA_BUCKET, summarizeReactions } from "@/lib/community";

export interface FeedComment { id: string; author_id: string | null; author_name: string; author_is_staff: boolean; body: string; hidden_at: string | null; created_at: string }
export interface FeedPost {
  id: string; author_id: string | null; author_name: string; author_is_staff: boolean; body: string; pinned: boolean;
  hidden_at: string | null; edited_at: string | null; created_at: string; comments: FeedComment[];
  reactions: ReturnType<typeof summarizeReactions> extends Map<string, infer V> ? V | undefined : never;
  poll: FeedPoll | null;
  media: FeedMedia[];
}
export interface FeedMedia { id: string; kind: "image" | "video"; url: string; width: number | null; height: number | null }
export interface FeedPoll { id: string; question: string; options: string[]; multiple: boolean; closed: boolean; results: { votes: number; mine: boolean }[]; total: number }

/** Feed eines Bereichs (RLS filtert: ausgeblendete Inhalte sehen nur Autor und Moderation). */
export async function loadFeed(spaceId: string, userId: string, limit = 50): Promise<FeedPost[]> {
  const supabase = await createClient();
  const { data: posts } = await supabase.from("community_posts")
    .select("id, author_id, author_name, author_is_staff, body, pinned, hidden_at, edited_at, created_at")
    .eq("space_id", spaceId).order("pinned", { ascending: false }).order("created_at", { ascending: false }).limit(limit);
  // Blockierte Personen (nur für mich): ihre Beiträge und Kommentare ausblenden
  const { data: blocks } = await supabase.from("community_blocks").select("blocked_id").eq("user_id", userId);
  const blocked = new Set((blocks ?? []).map((b) => b.blocked_id));
  const visible = (posts ?? []).filter((p) => !p.author_id || !blocked.has(p.author_id));
  const ids = visible.map((p) => p.id);
  if (!ids.length) return [];
  const [{ data: comments }, { data: reactions }, { data: polls }, { data: mediaRows }] = await Promise.all([
    supabase.from("community_comments").select("id, post_id, author_id, author_name, author_is_staff, body, hidden_at, created_at").in("post_id", ids).order("created_at").limit(1000),
    supabase.from("community_reactions").select("post_id, user_id, kind").in("post_id", ids).limit(5000),
    supabase.from("community_polls").select("id, post_id, question, options, multiple, closes_at").in("post_id", ids),
    supabase.from("community_media").select("id, post_id, kind, path, width, height").in("post_id", ids).eq("status", "ready")
      .order("position").order("created_at").limit(400),
  ]);
  // Kurzlebige Signed URLs (RLS auf Speicher prüft Sichtbarkeit erneut)
  const signed = mediaRows?.length
    ? (await supabase.storage.from(COMMUNITY_MEDIA_BUCKET).createSignedUrls(mediaRows.map((m) => m.path), 3600)).data ?? []
    : [];
  const urlByPath = new Map(signed.filter((x) => x.signedUrl && x.path).map((x) => [x.path!, x.signedUrl]));
  const mediaByPost = new Map<string, FeedMedia[]>();
  for (const m of mediaRows ?? []) {
    const url = urlByPath.get(m.path);
    if (!url || !m.post_id) continue;
    mediaByPost.set(m.post_id, [...(mediaByPost.get(m.post_id) ?? []), { id: m.id, kind: m.kind as FeedMedia["kind"], url, width: m.width, height: m.height }]);
  }
  const nowIso = new Date().toISOString();
  const pollMap = new Map<string, FeedPoll>();
  await Promise.all((polls ?? []).map(async (q) => {
    const { data: res } = await supabase.rpc("poll_results", { p_poll: q.id });
    const results = q.options.map((_, i) => {
      const r = (res ?? []).find((x) => x.option_idx === i);
      return { votes: r?.votes ?? 0, mine: r?.mine ?? false };
    });
    pollMap.set(q.post_id, {
      id: q.id, question: q.question, options: q.options, multiple: q.multiple, closed: Boolean(q.closes_at && q.closes_at <= nowIso),
      results, total: results.reduce((a, b) => a + b.votes, 0),
    });
  }));
  const summary = summarizeReactions(reactions ?? [], userId);
  return visible.map((p) => ({
    ...p,
    comments: (comments ?? []).filter((c) => c.post_id === p.id && !(c.author_id && blocked.has(c.author_id))),
    reactions: summary.get(p.id),
    poll: pollMap.get(p.id) ?? null,
    media: mediaByPost.get(p.id) ?? [],
  }));
}
