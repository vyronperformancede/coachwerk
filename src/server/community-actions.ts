"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient, requirePermission, requireUser } from "@/server/auth";
import type { ActionState } from "@/lib/action-state";
import { COMMUNITY_REACTIONS, MAX_POST_MEDIA, REPORT_REASONS } from "@/lib/community";

const uuid = z.string().uuid();

/** Beiträge, Kommentare, Reaktionen und Meldungen werden von Team und Kunden gemeinsam genutzt.
 *  Die Berechtigung (Bereich lesbar, nur Team postet in Team-Bereichen, Moderation) prüfen RLS und Trigger. */
function refresh(spaceId: string) {
  revalidatePath(`/app/community/${spaceId}`);
  revalidatePath(`/kunde/community/${spaceId}`);
}

async function spaceOrg(spaceId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("community_spaces").select("organization_id").eq("id", spaceId).maybeSingle();
  return data?.organization_id ?? null;
}

export async function createPostAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireUser();
  const parsed = z.object({
    spaceId: uuid, body: z.string().trim().max(4000),
    // Bereits hochgeladene, geprüfte Fotos/Videos (IDs aus dem Direkt-Upload)
    media: z.string().optional().transform((v) => (v ? v.split(",").filter(Boolean) : [])).pipe(z.array(uuid).max(MAX_POST_MEDIA)),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  if (!parsed.data.body && parsed.data.media.length === 0) return { error: "community.errors.empty" };
  const org = await spaceOrg(parsed.data.spaceId);
  if (!org) return { error: "errors.forbidden" };
  // Optionale Umfrage: Frage + 2–6 Antworten (eine pro Zeile)
  const question = String(form.get("poll_question") ?? "").trim();
  const options = String(form.get("poll_options") ?? "").split("\n").map((o) => o.trim()).filter(Boolean);
  if (question && (question.length > 200 || options.length < 2 || options.length > 6 || options.some((o) => o.length > 100))) {
    return { error: "community.errors.poll" };
  }
  const supabase = await createClient();
  const postId = crypto.randomUUID();
  const { error } = await supabase.from("community_posts").insert({
    id: postId, space_id: parsed.data.spaceId, organization_id: org, author_name: "-", body: parsed.data.body, pinned: form.get("pinned") === "on",
  });
  if (error) return { error: error.message.includes("staff_only") ? "community.errors.staffOnly" : "errors.forbidden" };
  // Medien anhängen (Trigger: nur eigene, geprüfte Uploads im selben Bereich, höchstens 4)
  const mediaIds = [...new Set(parsed.data.media)];
  if (mediaIds.length) {
    // eine Anweisung: entweder alle oder keines (Reihenfolge = Upload-Reihenfolge)
    const { data: attached, error: mediaErr } = await supabase.from("community_media").update({ post_id: postId }).in("id", mediaIds).select("id");
    if (mediaErr || (attached?.length ?? 0) !== mediaIds.length) {
      await supabase.from("community_posts").delete().eq("id", postId);
      return { error: "community.errors.media" };
    }
  }
  if (question) {
    const days = Number(form.get("poll_days") ?? 0);
    const { error: pollErr } = await supabase.from("community_polls").insert({
      post_id: postId, organization_id: org, question, options, multiple: form.get("poll_multiple") === "on",
      closes_at: days > 0 && days <= 60 ? new Date(Date.now() + days * 86_400_000).toISOString() : null,
    });
    if (pollErr) {
      await supabase.from("community_posts").delete().eq("id", postId);
      return { error: "community.errors.poll" };
    }
  }
  refresh(parsed.data.spaceId);
  return { ok: true, message: "community.posted" };
}

export async function createCommentAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireUser();
  const parsed = z.object({ spaceId: uuid, postId: uuid, body: z.string().trim().min(1).max(2000) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const org = await spaceOrg(parsed.data.spaceId);
  if (!org) return { error: "errors.forbidden" };
  const supabase = await createClient();
  const { error } = await supabase.from("community_comments").insert({ post_id: parsed.data.postId, organization_id: org, author_name: "-", body: parsed.data.body });
  if (error) return { error: "errors.forbidden" };
  refresh(parsed.data.spaceId);
  return { ok: true };
}

export async function toggleReactionAction(form: FormData) {
  const user = await requireUser();
  const parsed = z.object({ spaceId: uuid, postId: uuid, kind: z.enum(COMMUNITY_REACTIONS) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return;
  const supabase = await createClient();
  const { data: post } = await supabase.from("community_posts").select("organization_id").eq("id", parsed.data.postId).maybeSingle();
  if (!post) return;
  const { data: existing } = await supabase.from("community_reactions").select("kind")
    .eq("post_id", parsed.data.postId).eq("user_id", user.id).eq("kind", parsed.data.kind).maybeSingle();
  if (existing) await supabase.from("community_reactions").delete().eq("post_id", parsed.data.postId).eq("user_id", user.id).eq("kind", parsed.data.kind);
  else await supabase.from("community_reactions").insert({ post_id: parsed.data.postId, user_id: user.id, organization_id: post.organization_id, kind: parsed.data.kind });
  refresh(parsed.data.spaceId);
}

export async function reportContentAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const parsed = z.object({
    spaceId: uuid, postId: uuid.optional(), commentId: uuid.optional(), reason: z.enum(REPORT_REASONS), note: z.string().trim().max(500).optional(),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success || (!parsed.data.postId === !parsed.data.commentId)) return { error: "errors.validation" };
  const org = await spaceOrg(parsed.data.spaceId);
  if (!org) return { error: "errors.forbidden" };
  const supabase = await createClient();
  const { error } = await supabase.from("community_reports").insert({
    organization_id: org, reporter_id: user.id, post_id: parsed.data.postId ?? null, comment_id: parsed.data.commentId ?? null,
    reason: parsed.data.reason, note: parsed.data.note || null,
  });
  if (error) return { error: "errors.forbidden" };
  revalidatePath("/app/community");
  return { ok: true, message: "community.reported" };
}

/** Andere Kunden blockieren: deren Beiträge und Kommentare sind für mich ausgeblendet (App-Store-Richtlinie 1.2).
 *  Team-Mitglieder und man selbst sind nicht blockierbar (zusätzlich per RLS geprüft). */
export async function blockMemberAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { user } = await requireClient();
  const parsed = z.object({ spaceId: uuid, postId: uuid.optional(), commentId: uuid.optional() }).safeParse(Object.fromEntries(form));
  if (!parsed.success || (!parsed.data.postId === !parsed.data.commentId)) return { error: "errors.validation" };
  const supabase = await createClient();
  const { data: src } = parsed.data.postId
    ? await supabase.from("community_posts").select("organization_id, author_id, author_name, author_is_staff").eq("id", parsed.data.postId).maybeSingle()
    : await supabase.from("community_comments").select("organization_id, author_id, author_name, author_is_staff").eq("id", parsed.data.commentId!).maybeSingle();
  if (!src || !src.author_id || src.author_is_staff || src.author_id === user.id) return { error: "errors.forbidden" };
  const { error } = await supabase.from("community_blocks").upsert(
    { organization_id: src.organization_id, user_id: user.id, blocked_id: src.author_id, blocked_name: src.author_name.slice(0, 80) || "-" },
    { onConflict: "organization_id,user_id,blocked_id", ignoreDuplicates: true },
  );
  if (error) return { error: "errors.forbidden" };
  refresh(parsed.data.spaceId);
  revalidatePath("/kunde/community");
  return { ok: true, message: "community.blocked" };
}

export async function unblockMemberAction(form: FormData) {
  const { user, membership } = await requireClient();
  const id = uuid.safeParse(form.get("blockedId"));
  if (!id.success) return;
  const supabase = await createClient();
  await supabase.from("community_blocks").delete().eq("organization_id", membership.organizationId).eq("user_id", user.id).eq("blocked_id", id.data);
  revalidatePath("/kunde/community", "layout");
}

/** Eigene Beiträge/Kommentare löschen; Moderation (clients.manage) darf ebenfalls löschen. */
export async function deleteContentAction(form: FormData) {
  await requireUser();
  const spaceId = uuid.parse(form.get("spaceId"));
  const supabase = await createClient();
  const postId = form.get("postId"), commentId = form.get("commentId");
  if (typeof postId === "string" && uuid.safeParse(postId).success) await supabase.from("community_posts").delete().eq("id", postId);
  else if (typeof commentId === "string" && uuid.safeParse(commentId).success) await supabase.from("community_comments").delete().eq("id", commentId);
  refresh(spaceId);
}

/** Moderation: ausblenden/einblenden und anheften (Trigger erlaubt dies nur mit clients.manage). */
export async function moderateAction(form: FormData) {
  await requirePermission("clients.manage");
  const parsed = z.object({
    spaceId: uuid, postId: uuid.optional(), commentId: uuid.optional(), op: z.enum(["hide", "unhide", "pin", "unpin"]), reportId: uuid.optional(),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return;
  const { spaceId, postId, commentId, op, reportId } = parsed.data;
  const supabase = await createClient();
  const hidden = op === "hide" ? new Date().toISOString() : null;
  if (postId) {
    if (op === "pin" || op === "unpin") await supabase.from("community_posts").update({ pinned: op === "pin" }).eq("id", postId);
    else await supabase.from("community_posts").update({ hidden_at: hidden }).eq("id", postId);
  } else if (commentId && (op === "hide" || op === "unhide")) {
    await supabase.from("community_comments").update({ hidden_at: hidden }).eq("id", commentId);
  }
  if (reportId) {
    const user = await requireUser();
    await supabase.from("community_reports").update({ resolved_at: new Date().toISOString(), resolved_by: user.id }).eq("id", reportId);
  }
  refresh(spaceId);
  revalidatePath("/app/community");
}

export async function resolveReportAction(form: FormData) {
  const { user } = await requirePermission("clients.manage");
  const id = uuid.parse(form.get("id"));
  const supabase = await createClient();
  await supabase.from("community_reports").update({ resolved_at: new Date().toISOString(), resolved_by: user.id }).eq("id", id);
  revalidatePath("/app/community");
}

// --- Bereiche und Regeln (Team) ---------------------------------------------

export async function createSpaceAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership, user } = await requirePermission("clients.manage");
  const parsed = z.object({
    name: z.string().trim().min(1).max(80), description: z.string().trim().max(1000).optional(),
    groupId: uuid.optional().or(z.literal("")), posting: z.enum(["all", "staff"]),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("community_spaces").insert({
    organization_id: membership.organizationId, name: parsed.data.name, description: parsed.data.description || null,
    group_id: parsed.data.groupId || null, posting: parsed.data.posting, created_by: user.id,
  });
  if (error) return { error: "errors.forbidden" };
  revalidatePath("/app/community");
  return { ok: true, message: "community.spaceCreated" };
}

export async function archiveSpaceAction(form: FormData) {
  await requirePermission("clients.manage");
  const id = uuid.parse(form.get("id"));
  const supabase = await createClient();
  await supabase.from("community_spaces").update({ archived_at: new Date().toISOString() }).eq("id", id);
  revalidatePath("/app/community");
  const { redirect } = await import("next/navigation");
  redirect("/app/community");
}

export async function saveRulesAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await requirePermission("clients.manage");
  const rules = z.string().trim().min(1).max(4000).safeParse(form.get("rules"));
  if (!rules.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("community_settings").upsert({ organization_id: membership.organizationId, rules: rules.data, updated_at: new Date().toISOString() });
  if (error) return { error: "errors.forbidden" };
  revalidatePath("/app/community");
  return { ok: true, message: "community.rulesSaved" };
}

// --- Teilnahme (Kunden) -----------------------------------------------------

export async function joinCommunityAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { user, membership } = await requireClient();
  const parsed = z.object({ display_name: z.string().trim().min(2).max(40), accept: z.literal("on") }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "community.errors.join" };
  const supabase = await createClient();
  const { error } = await supabase.from("community_profiles").upsert({
    organization_id: membership.organizationId, user_id: user.id, display_name: parsed.data.display_name, accepted_rules_at: new Date().toISOString(),
  });
  if (error) return { error: "errors.forbidden" };
  revalidatePath("/kunde/community");
  return { ok: true, message: "community.joined" };
}

/** Austritt: Profil löschen. Eigene Beiträge bleiben auf Wunsch erhalten oder werden mit gelöscht. */
export async function leaveCommunityAction(form: FormData) {
  const { user, membership } = await requireClient();
  const supabase = await createClient();
  if (form.get("deleteContent") === "on") {
    await supabase.from("community_posts").delete().eq("author_id", user.id).eq("organization_id", membership.organizationId);
    await supabase.from("community_comments").delete().eq("author_id", user.id).eq("organization_id", membership.organizationId);
  }
  await supabase.from("community_profiles").delete().eq("user_id", user.id).eq("organization_id", membership.organizationId);
  revalidatePath("/kunde/community");
}

export async function votePollAction(form: FormData) {
  const user = await requireUser();
  const parsed = z.object({ spaceId: uuid, pollId: uuid, option: z.coerce.number().int().min(0).max(5) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return;
  const supabase = await createClient();
  const { data: poll } = await supabase.from("community_polls").select("organization_id, multiple").eq("id", parsed.data.pollId).maybeSingle();
  if (!poll) return;
  const { data: mine } = await supabase.from("community_poll_votes").select("option_idx").eq("poll_id", parsed.data.pollId).eq("user_id", user.id);
  const has = (mine ?? []).some((v) => v.option_idx === parsed.data.option);
  if (has) {
    await supabase.from("community_poll_votes").delete().eq("poll_id", parsed.data.pollId).eq("user_id", user.id).eq("option_idx", parsed.data.option);
  } else {
    // Einfachauswahl: bisherige Stimme ersetzen
    if (!poll.multiple && mine?.length) await supabase.from("community_poll_votes").delete().eq("poll_id", parsed.data.pollId).eq("user_id", user.id);
    await supabase.from("community_poll_votes").insert({ poll_id: parsed.data.pollId, user_id: user.id, organization_id: poll.organization_id, option_idx: parsed.data.option });
  }
  refresh(parsed.data.spaceId);
}

export async function closePollAction(form: FormData) {
  await requireUser();
  const parsed = z.object({ spaceId: uuid, pollId: uuid }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return;
  const supabase = await createClient();
  await supabase.from("community_polls").update({ closes_at: new Date().toISOString() }).eq("id", parsed.data.pollId);
  refresh(parsed.data.spaceId);
}

/** Sperre: Kunde kann die Community nicht mehr lesen oder beschreiben (Team kann nicht gesperrt werden). */
export async function banMemberAction(form: FormData) {
  const { membership, user } = await requirePermission("clients.manage");
  const parsed = z.object({ spaceId: uuid.optional(), userId: uuid }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return;
  const supabase = await createClient();
  await supabase.from("community_bans").upsert({ organization_id: membership.organizationId, user_id: parsed.data.userId, created_by: user.id });
  if (parsed.data.spaceId) refresh(parsed.data.spaceId);
  revalidatePath("/app/community");
}

export async function unbanMemberAction(form: FormData) {
  const { membership } = await requirePermission("clients.manage");
  const userId = uuid.parse(form.get("userId"));
  const supabase = await createClient();
  await supabase.from("community_bans").delete().eq("organization_id", membership.organizationId).eq("user_id", userId);
  revalidatePath("/app/community");
}
