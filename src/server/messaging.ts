import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

export type ConversationKind = Database["public"]["Enums"]["conversation_kind"];
export type MessageKind = Database["public"]["Enums"]["message_kind"];
export type LinkType = Database["public"]["Enums"]["message_link_type"];

export interface ConversationMember {
  userId: string;
  displayName: string;
  role: "member" | "admin";
  clientId: string | null;
  muted: boolean;
}

export interface ConversationSummary {
  id: string;
  kind: ConversationKind;
  title: string;
  clientId: string | null;
  lastMessageAt: string | null;
  archived: boolean;
  readReceipts: boolean;
  members: ConversationMember[];
  unread: number;
  muted: boolean;
  preview: { kind: MessageKind; body: string | null; deleted: boolean; mine: boolean } | null;
}

export interface ChatMessage {
  id: string;
  senderId: string | null;
  kind: MessageKind;
  body: string | null;
  createdAt: string;
  editedAt: string | null;
  deletedAt: string | null;
  systemKey: string | null;
  file: { id: string; mime: string; width: number | null; height: number | null } | null;
  replyTo: { id: string; senderId: string | null; body: string | null; kind: MessageKind; deleted: boolean } | null;
  link: { type: LinkType; id: string; label: string | null } | null;
}

/** Titel einer Unterhaltung aus Sicht des Betrachters (Direktchat: die jeweils andere Seite). */
function conversationTitle(kind: ConversationKind, title: string | null, members: ConversationMember[], me: string, iAmClient: boolean) {
  if (kind !== "direct") return title ?? "";
  if (!iAmClient) return members.find((m) => m.clientId)?.displayName ?? title ?? "";
  const team = members.filter((m) => !m.clientId && m.userId !== me).map((m) => m.displayName);
  return team.join(", ");
}

export async function loadUnreadTotal(): Promise<number> {
  const supabase = await createClient();
  const [{ data: counts }, { data: auth }] = await Promise.all([supabase.rpc("my_unread_counts"), supabase.auth.getUser()]);
  if (!counts?.length || !auth.user) return 0;
  const { data: muted } = await supabase.from("conversation_members").select("conversation_id").eq("user_id", auth.user.id).eq("muted", true);
  const mutedIds = new Set((muted ?? []).map((m) => m.conversation_id));
  return counts.filter((c) => !mutedIds.has(c.conversation_id)).reduce((s, c) => s + Number(c.unread), 0);
}

export async function loadConversations(userId: string, opts: { archived?: boolean } = {}): Promise<ConversationSummary[]> {
  const supabase = await createClient();
  let q = supabase
    .from("conversations")
    .select("id, kind, title, client_id, last_message_at, archived_at, read_receipts, created_at, conversation_members(user_id, display_name, role, client_id, muted, left_at)")
    .order("last_message_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(200);
  q = opts.archived ? q.not("archived_at", "is", null) : q.is("archived_at", null);
  const [{ data: rows }, { data: counts }] = await Promise.all([q, supabase.rpc("my_unread_counts")]);
  const unread = new Map((counts ?? []).map((c) => [c.conversation_id, Number(c.unread)]));
  const list = rows ?? [];

  // Vorschau: letzte Nachricht je Unterhaltung (parallel, begrenzt)
  const previews = await Promise.all(
    list.slice(0, 100).map((c) =>
      supabase.from("messages").select("kind, body, deleted_at, sender_id").eq("conversation_id", c.id)
        .order("created_at", { ascending: false }).limit(1).maybeSingle(),
    ),
  );

  return list.map((c, i) => {
    const members: ConversationMember[] = c.conversation_members
      .filter((m) => m.left_at === null)
      .map((m) => ({ userId: m.user_id, displayName: m.display_name, role: m.role as "member" | "admin", clientId: m.client_id, muted: m.muted }));
    const mine = members.find((m) => m.userId === userId);
    const p = previews[i]?.data;
    return {
      id: c.id,
      kind: c.kind,
      title: conversationTitle(c.kind, c.title, members, userId, Boolean(mine?.clientId)),
      clientId: c.client_id,
      lastMessageAt: c.last_message_at,
      archived: c.archived_at !== null,
      readReceipts: c.read_receipts,
      members,
      unread: unread.get(c.id) ?? 0,
      muted: mine?.muted ?? false,
      preview: p ? { kind: p.kind, body: p.body, deleted: p.deleted_at !== null, mine: p.sender_id === userId } : null,
    };
  });
}

export async function loadConversation(id: string, userId: string) {
  const supabase = await createClient();
  const { data: c } = await supabase
    .from("conversations")
    .select("id, organization_id, kind, title, client_id, archived_at, read_receipts, conversation_members(user_id, display_name, role, client_id, muted, left_at)")
    .eq("id", id)
    .maybeSingle();
  if (!c) return null;
  const members: ConversationMember[] = c.conversation_members
    .filter((m) => m.left_at === null)
    .map((m) => ({ userId: m.user_id, displayName: m.display_name, role: m.role as "member" | "admin", clientId: m.client_id, muted: m.muted }));
  const me = members.find((m) => m.userId === userId);
  const isAdmin = me?.role === "admin";
  return {
    id: c.id,
    organizationId: c.organization_id,
    kind: c.kind,
    title: conversationTitle(c.kind, c.title, members, userId, Boolean(me?.clientId)),
    rawTitle: c.title,
    clientId: c.client_id,
    archived: c.archived_at !== null,
    readReceipts: c.read_receipts,
    members,
    // Teilnehmer, die früher dabei waren, bleiben als Absendername auflösbar
    allNames: Object.fromEntries(c.conversation_members.map((m) => [m.user_id, m.display_name])) as Record<string, string>,
    isAdmin,
    muted: me?.muted ?? false,
    canPost: c.archived_at === null && (c.kind !== "announcement" || isAdmin),
  };
}

export const PAGE_SIZE = 100;

export async function loadMessages(conversationId: string, before?: string): Promise<{ messages: ChatMessage[]; hasMore: boolean }> {
  const supabase = await createClient();
  let q = supabase
    .from("messages")
    .select("id, sender_id, kind, body, created_at, edited_at, deleted_at, system_key, reply_to_id, link_type, link_id, files(id, mime_type, width, height)")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(PAGE_SIZE + 1);
  if (before) q = q.lt("created_at", before);
  const { data } = await q;
  const rows = (data ?? []).slice(0, PAGE_SIZE).reverse();
  const byId = new Map(rows.map((r) => [r.id, r]));

  // Antworten auf ältere Nachrichten nachladen
  const missing = [...new Set(rows.map((r) => r.reply_to_id).filter((x): x is string => Boolean(x) && !byId.has(x!)))];
  const replies = new Map<string, { id: string; sender_id: string | null; body: string | null; kind: MessageKind; deleted_at: string | null }>();
  if (missing.length) {
    const { data: extra } = await supabase.from("messages").select("id, sender_id, body, kind, deleted_at").in("id", missing);
    for (const e of extra ?? []) replies.set(e.id, e);
  }
  for (const r of rows) replies.set(r.id, r);

  const labels = await loadLinkLabels(rows.filter((r) => r.link_type && r.link_id).map((r) => ({ type: r.link_type!, id: r.link_id! })));

  return {
    hasMore: (data ?? []).length > PAGE_SIZE,
    messages: rows.map((r) => {
      const reply = r.reply_to_id ? replies.get(r.reply_to_id) : undefined;
      return {
        id: r.id,
        senderId: r.sender_id,
        kind: r.kind,
        body: r.body,
        createdAt: r.created_at,
        editedAt: r.edited_at,
        deletedAt: r.deleted_at,
        systemKey: r.system_key,
        file: r.files ? { id: r.files.id, mime: r.files.mime_type, width: r.files.width, height: r.files.height } : null,
        replyTo: reply ? { id: reply.id, senderId: reply.sender_id, body: reply.body, kind: reply.kind, deleted: reply.deleted_at !== null } : null,
        link: r.link_type && r.link_id ? { type: r.link_type, id: r.link_id, label: labels.get(`${r.link_type}:${r.link_id}`) ?? null } : null,
      };
    }),
  };
}

/** Lesestand der anderen Mitglieder (nur sichtbar, wenn Lesebestätigungen aktiv sind – RLS). */
export async function loadReadStates(conversationId: string): Promise<Record<string, string>> {
  const supabase = await createClient();
  const { data } = await supabase.from("conversation_reads").select("user_id, last_read_at").eq("conversation_id", conversationId);
  return Object.fromEntries((data ?? []).map((r) => [r.user_id, r.last_read_at]));
}

async function loadLinkLabels(links: { type: LinkType; id: string }[]) {
  const supabase = await createClient();
  const ids = (t: LinkType) => [...new Set(links.filter((l) => l.type === t).map((l) => l.id))];
  const out = new Map<string, string>();
  const [programs, plans, checkins] = await Promise.all([
    ids("workout_program").length ? supabase.from("workout_programs").select("id, name").in("id", ids("workout_program")) : null,
    ids("nutrition_plan").length ? supabase.from("nutrition_plans").select("id, name").in("id", ids("nutrition_plan")) : null,
    ids("checkin").length ? supabase.from("checkins").select("id, due_date").in("id", ids("checkin")) : null,
  ]);
  for (const p of programs?.data ?? []) out.set(`workout_program:${p.id}`, p.name);
  for (const p of plans?.data ?? []) out.set(`nutrition_plan:${p.id}`, p.name);
  for (const c of checkins?.data ?? []) out.set(`checkin:${c.id}`, c.due_date);
  return out;
}

export interface LinkOption { type: LinkType; id: string; label: string }

/** Verknüpfbare Objekte eines Kunden (Programme, Ernährungspläne, Check-ins) – sichtbar laut RLS. */
export async function loadLinkOptions(clientId: string): Promise<LinkOption[]> {
  const supabase = await createClient();
  const [programs, plans, checkins] = await Promise.all([
    supabase.from("program_assignments").select("program_id, workout_programs(name)").eq("client_id", clientId).in("status", ["scheduled", "active", "paused"]).limit(20),
    supabase.from("nutrition_assignments").select("plan_id, nutrition_plans(name)").eq("client_id", clientId).in("status", ["scheduled", "active"]).limit(20),
    supabase.from("checkins").select("id, due_date").eq("client_id", clientId).order("due_date", { ascending: false }).limit(10),
  ]);
  return [
    ...(programs.data ?? []).filter((p) => p.workout_programs).map((p) => ({ type: "workout_program" as const, id: p.program_id, label: p.workout_programs!.name })),
    ...(plans.data ?? []).filter((p) => p.nutrition_plans).map((p) => ({ type: "nutrition_plan" as const, id: p.plan_id, label: p.nutrition_plans!.name })),
    ...(checkins.data ?? []).map((c) => ({ type: "checkin" as const, id: c.id, label: c.due_date })),
  ];
}

export async function loadSnippets() {
  const supabase = await createClient();
  const { data } = await supabase.from("message_snippets").select("id, title, body, owner_id").order("title");
  return data ?? [];
}

export async function loadMessagingSettings(orgId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("messaging_settings").select("*").eq("organization_id", orgId).maybeSingle();
  return data;
}

/** Volltextsuche (einfach, ILIKE) über alle Unterhaltungen, in denen man Mitglied ist (RLS). */
export async function searchMessages(query: string) {
  const supabase = await createClient();
  const term = query.trim().slice(0, 100).replace(/[\\%_]/g, (m) => `\\${m}`);
  if (term.length < 2) return [];
  const { data } = await supabase
    .from("messages")
    .select("id, conversation_id, body, created_at, sender_id")
    .ilike("body", `%${term}%`)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(50);
  return data ?? [];
}

export async function loadOrgTimezone(orgId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("organizations").select("timezone").eq("id", orgId).maybeSingle();
  return data?.timezone ?? "Europe/Berlin";
}

/** Auswählbare Mitglieder für Gruppen: Kunden mit App-Zugang (laut RLS sichtbar) und aktives Team. */
export async function loadGroupCandidates(orgId: string, excludeUserId: string) {
  const supabase = await createClient();
  const [{ data: clients }, { data: staff }] = await Promise.all([
    supabase.from("clients").select("id, first_name, last_name").eq("organization_id", orgId).not("user_id", "is", null)
      .is("archived_at", null).order("first_name").limit(500),
    supabase.from("organization_members").select("user_id, role, profiles(full_name, display_name)").eq("organization_id", orgId)
      .eq("status", "active").not("role", "in", "(client,prospect)").limit(200),
  ]);
  return {
    clients: (clients ?? []).map((c) => ({ id: c.id, name: `${c.first_name} ${c.last_name}`.trim() })),
    staff: (staff ?? []).filter((s) => s.user_id !== excludeUserId)
      .map((s) => ({ id: s.user_id, name: s.profiles?.display_name || s.profiles?.full_name || "Team" })),
  };
}
