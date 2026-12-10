"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { requireClient, requirePermission, requireUser } from "@/server/auth";
import { rateLimit } from "@/lib/rate-limit";
import { BUCKET } from "@/server/files";
import type { ActionState } from "@/lib/action-state";

const uuid = z.string().uuid();
type Result = { ok: true } | { ok: false; error: string };

function revalidateChats(conversationId?: string) {
  revalidatePath("/app/nachrichten");
  revalidatePath("/kunde/nachrichten");
  if (conversationId) {
    revalidatePath(`/app/nachrichten/${conversationId}`);
    revalidatePath(`/kunde/nachrichten/${conversationId}`);
  }
}

function mapError(message: string | undefined): string {
  if (!message) return "errors.forbidden";
  if (message.includes("edit_window_closed")) return "messages.errors.editWindow";
  if (message.includes("file_kind_mismatch") || message.includes("file_not_allowed")) return "messages.errors.file";
  if (message.includes("link_not_allowed")) return "messages.errors.link";
  if (message.includes("client_no_account")) return "messages.errors.noAccount";
  if (message.includes("client_not_allowed") || message.includes("member_not_allowed")) return "messages.errors.member";
  return "errors.forbidden";
}

// ---------------------------------------------------------------------------
// Senden, Bearbeiten, Löschen, Gelesen
// ---------------------------------------------------------------------------

const sendSchema = z.object({
  id: uuid,
  conversationId: uuid,
  kind: z.enum(["text", "voice", "image", "video", "file"]),
  body: z.string().max(8000),
  fileId: uuid.nullable(),
  replyToId: uuid.nullable(),
  link: z.object({ type: z.enum(["workout_program", "nutrition_plan", "checkin"]), id: uuid }).nullable(),
});
export type SendInput = z.input<typeof sendSchema>;

export async function sendMessageAction(input: SendInput): Promise<Result> {
  const user = await requireUser();
  const parsed = sendSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "errors.validation" };
  const p = parsed.data;
  const body = p.body.trim();
  if (p.kind === "text" && !body) return { ok: false, error: "errors.validation" };
  if ((p.kind === "text") !== (p.fileId === null)) return { ok: false, error: "errors.validation" };
  if (!rateLimit(`msg:${user.id}`, 60, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const supabase = await createClient();
  const { data: conv } = await supabase.from("conversations").select("organization_id").eq("id", p.conversationId).maybeSingle();
  if (!conv) return { ok: false, error: "errors.forbidden" };
  const { error } = await supabase.from("messages").insert({
    id: p.id, conversation_id: p.conversationId, organization_id: conv.organization_id, sender_id: user.id,
    kind: p.kind, body: body || null, file_id: p.fileId, reply_to_id: p.replyToId,
    link_type: p.link?.type ?? null, link_id: p.link?.id ?? null,
  });
  // Doppelt gesendete Nachricht (gleiche ID, z. B. nach Netzwerkfehler) gilt als erfolgreich
  if (error && error.code !== "23505") return { ok: false, error: mapError(error.message) };
  revalidateChats(p.conversationId);
  return { ok: true };
}

export async function editMessageAction(messageId: string, body: string): Promise<Result> {
  await requireUser();
  const parsed = z.object({ id: uuid, body: z.string().trim().min(1).max(8000) }).safeParse({ id: messageId, body });
  if (!parsed.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("edit_message", { p_message: parsed.data.id, p_body: parsed.data.body });
  if (error) return { ok: false, error: mapError(error.message) };
  revalidateChats();
  return { ok: true };
}

export async function deleteMessageAction(messageId: string): Promise<Result> {
  await requireUser();
  if (!uuid.safeParse(messageId).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { data: fileId, error } = await supabase.rpc("delete_message", { p_message: messageId });
  if (error) return { ok: false, error: mapError(error.message) };
  // Anhang entfernen: Systemprozess nach erfolgreicher Berechtigungsprüfung durch die RPC
  if (fileId) {
    const service = createServiceClient();
    const { data: f } = await service.from("files").select("path").eq("id", fileId).maybeSingle();
    if (f) {
      await service.storage.from(BUCKET).remove([f.path]);
      await service.from("files").delete().eq("id", fileId);
    }
  }
  revalidateChats();
  return { ok: true };
}

export async function markReadAction(conversationId: string): Promise<Result> {
  await requireUser();
  if (!uuid.safeParse(conversationId).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_conversation_read", { p_conv: conversationId });
  return error ? { ok: false, error: "errors.forbidden" } : { ok: true };
}

export async function setMutedAction(conversationId: string, muted: boolean): Promise<Result> {
  await requireUser();
  if (!uuid.safeParse(conversationId).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_conversation_muted", { p_conv: conversationId, p_muted: muted });
  if (error) return { ok: false, error: "errors.forbidden" };
  revalidateChats(conversationId);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Unterhaltungen öffnen / anlegen / verwalten
// ---------------------------------------------------------------------------

export async function openClientChatAction(): Promise<void> {
  const { clientId } = await requireClient();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("ensure_direct_conversation", { p_client: clientId });
  if (error || !data) redirect("/kunde/nachrichten?error=1");
  redirect(`/kunde/nachrichten/${data}`);
}

export async function openStaffChatAction(form: FormData): Promise<void> {
  await requirePermission("messages.use");
  const clientId = uuid.safeParse(form.get("clientId"));
  if (!clientId.success) redirect("/app/nachrichten");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("ensure_direct_conversation", { p_client: clientId.data });
  if (error || !data) redirect(`/app/nachrichten?error=${error?.message.includes("client_no_account") ? "noAccount" : "forbidden"}`);
  redirect(`/app/nachrichten/${data}`);
}

export async function createGroupAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await requirePermission("messages.use");
  const parsed = z.object({
    title: z.string().trim().min(1).max(120),
    kind: z.enum(["group", "announcement"]),
    clients: z.array(uuid).max(500),
    staff: z.array(uuid).max(100),
  }).safeParse({ title: form.get("title"), kind: form.get("kind"), clients: form.getAll("clients"), staff: form.getAll("staff") });
  if (!parsed.success) return { error: "errors.validation" };
  if (parsed.data.clients.length + parsed.data.staff.length === 0) return { error: "messages.errors.membersRequired" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_group_conversation", {
    p_org: membership.organizationId, p_kind: parsed.data.kind, p_title: parsed.data.title,
    p_client_ids: parsed.data.clients, p_staff_ids: parsed.data.staff,
  });
  if (error || !data) return { error: mapError(error?.message) };
  revalidateChats();
  redirect(`/app/nachrichten/${data}`);
}

export async function updateConversationAction(conversationId: string, patch: { title?: string; archived?: boolean; readReceipts?: boolean }): Promise<Result> {
  await requireUser();
  const parsed = z.object({
    id: uuid, title: z.string().trim().min(1).max(120).optional(), archived: z.boolean().optional(), readReceipts: z.boolean().optional(),
  }).safeParse({ id: conversationId, ...patch });
  if (!parsed.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_conversation", {
    p_conv: parsed.data.id,
    p_title: (parsed.data.title ?? null) as unknown as string,
    p_archived: (parsed.data.archived ?? null) as unknown as boolean,
    p_read_receipts: (parsed.data.readReceipts ?? null) as unknown as boolean,
  });
  if (error) return { ok: false, error: mapError(error.message) };
  revalidateChats(parsed.data.id);
  return { ok: true };
}

export async function addMembersAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requirePermission("messages.use");
  const parsed = z.object({ id: uuid, clients: z.array(uuid).max(500), staff: z.array(uuid).max(100) })
    .safeParse({ id: form.get("conversationId"), clients: form.getAll("clients"), staff: form.getAll("staff") });
  if (!parsed.success || parsed.data.clients.length + parsed.data.staff.length === 0) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_conversation_members", { p_conv: parsed.data.id, p_client_ids: parsed.data.clients, p_staff_ids: parsed.data.staff });
  if (error) return { error: mapError(error.message) };
  revalidateChats(parsed.data.id);
  return { ok: true, message: "messages.group.membersAdded" };
}

export async function removeMemberAction(conversationId: string, userId: string): Promise<Result> {
  await requireUser();
  if (!uuid.safeParse(conversationId).success || !uuid.safeParse(userId).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_conversation_member", { p_conv: conversationId, p_user: userId });
  if (error) return { ok: false, error: mapError(error.message) };
  revalidateChats(conversationId);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Textbausteine und Einstellungen
// ---------------------------------------------------------------------------

export async function saveSnippetAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { user, membership, permissions } = await requirePermission("messages.use");
  const parsed = z.object({
    id: z.union([z.literal(""), uuid]), title: z.string().trim().min(1).max(80), body: z.string().trim().min(1).max(4000), shared: z.boolean(),
  }).safeParse({ id: form.get("id") ?? "", title: form.get("title"), body: form.get("body"), shared: form.get("shared") === "on" });
  if (!parsed.success) return { error: "errors.validation" };
  const p = parsed.data;
  if (p.shared && !permissions.has("organization.manage")) return { error: "errors.forbidden" };
  const supabase = await createClient();
  const { error } = p.id
    ? await supabase.from("message_snippets").update({ title: p.title, body: p.body }).eq("id", p.id)
    : await supabase.from("message_snippets").insert({ organization_id: membership.organizationId, owner_id: p.shared ? null : user.id, title: p.title, body: p.body });
  if (error) return { error: "errors.forbidden" };
  revalidatePath("/app/nachrichten/einstellungen");
  return { ok: true, message: "messages.snippets.saved" };
}

export async function deleteSnippetAction(id: string): Promise<Result> {
  await requirePermission("messages.use");
  if (!uuid.safeParse(id).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("message_snippets").delete().eq("id", id).select("id");
  if (error || !data?.length) return { ok: false, error: "errors.forbidden" };
  revalidatePath("/app/nachrichten/einstellungen");
  return { ok: true };
}

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export async function saveMessagingSettingsAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await requirePermission("organization.manage");
  const days = [0, 1, 2, 3, 4, 5, 6];
  const hours: Record<string, { from: string; to: string }[]> = {};
  for (const d of days) {
    if (form.get(`day${d}`) !== "on") continue;
    const from = time.safeParse(form.get(`from${d}`));
    const to = time.safeParse(form.get(`to${d}`));
    if (!from.success || !to.success || from.data >= to.data) return { error: "errors.validation", fieldErrors: { [`day${d}`]: "messages.settings.invalidHours" } };
    hours[String(d)] = [{ from: from.data, to: to.data }];
  }
  const parsed = z.object({
    awayMode: z.enum(["off", "outside_hours", "always"]),
    awayText: z.string().trim().max(1000),
    welcomeEnabled: z.boolean(),
    welcomeText: z.string().trim().max(2000),
  }).safeParse({
    awayMode: form.get("awayMode"), awayText: form.get("awayText") ?? "",
    welcomeEnabled: form.get("welcomeEnabled") === "on", welcomeText: form.get("welcomeText") ?? "",
  });
  if (!parsed.success) return { error: "errors.validation" };
  const p = parsed.data;
  if (p.awayMode !== "off" && !p.awayText) return { error: "errors.validation", fieldErrors: { awayText: "messages.settings.textRequired" } };
  if (p.welcomeEnabled && !p.welcomeText) return { error: "errors.validation", fieldErrors: { welcomeText: "messages.settings.textRequired" } };
  if (p.awayMode === "outside_hours" && Object.keys(hours).length === 0) return { error: "messages.settings.hoursRequired" };
  const supabase = await createClient();
  const { error } = await supabase.from("messaging_settings").upsert({
    organization_id: membership.organizationId, business_hours: hours, away_mode: p.awayMode,
    away_text: p.awayText || null, welcome_enabled: p.welcomeEnabled, welcome_text: p.welcomeText || null,
  });
  if (error) return { error: "errors.forbidden" };
  revalidatePath("/app/nachrichten/einstellungen");
  return { ok: true, message: "messages.settings.saved" };
}
