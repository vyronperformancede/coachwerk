/** Gemeinsame Konstanten der Community (Server und Client). */
export const COMMUNITY_REACTIONS = ["like", "strong", "fire", "clap"] as const;
export type CommunityReaction = (typeof COMMUNITY_REACTIONS)[number];
export const REACTION_EMOJI: Record<CommunityReaction, string> = { like: "👍", strong: "💪", fire: "🔥", clap: "👏" };
export const REPORT_REASONS = ["spam", "offensive", "health", "privacy", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** Reaktionen je Beitrag zählen und markieren, welche die angemeldete Person gesetzt hat. */
export function summarizeReactions(rows: { post_id: string; user_id: string; kind: string }[], me: string) {
  const out = new Map<string, Record<CommunityReaction, { count: number; mine: boolean }>>();
  for (const r of rows) {
    if (!(COMMUNITY_REACTIONS as readonly string[]).includes(r.kind)) continue;
    let s = out.get(r.post_id);
    if (!s) {
      s = Object.fromEntries(COMMUNITY_REACTIONS.map((k) => [k, { count: 0, mine: false }])) as Record<CommunityReaction, { count: number; mine: boolean }>;
      out.set(r.post_id, s);
    }
    const k = r.kind as CommunityReaction;
    s[k].count += 1;
    if (r.user_id === me) s[k].mine = true;
  }
  return out;
}

/** Bilder und Videos in Community-Beiträgen (privater Bucket, Auslieferung per kurzlebiger Signed URL). */
export const COMMUNITY_MEDIA_BUCKET = "community-media";
export const MAX_POST_MEDIA = 4;
export const COMMUNITY_MEDIA_TYPES = {
  "image/jpeg": { ext: "jpg", kind: "image" }, "image/png": { ext: "png", kind: "image" }, "image/webp": { ext: "webp", kind: "image" },
  "video/mp4": { ext: "mp4", kind: "video" }, "video/quicktime": { ext: "mov", kind: "video" }, "video/webm": { ext: "webm", kind: "video" },
} as const;
