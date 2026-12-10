"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requirePermission, requireStaff } from "@/server/auth";
import { loadOrgTz } from "@/server/calendar";
import { zonedToUtc } from "@/lib/calendar";
import type { ActionState } from "@/lib/action-state";

const uuid = z.string().uuid();
const iso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const path = (id: string) => `/app/gruppen/${id}`;

async function memberIds(groupId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("client_group_members").select("client_id, clients!inner(status, archived_at)").eq("group_id", groupId);
  return (data ?? []).filter((m) => {
    const c = m.clients as unknown as { status: string; archived_at: string | null };
    return !c.archived_at && !["archived", "cancelled", "prospect"].includes(c.status);
  }).map((m) => m.client_id);
}

export async function saveGroupSettingsAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requirePermission("clients.manage");
  const parsed = z.object({ id: uuid, name: z.string().trim().min(1).max(80), description: z.string().trim().max(2000).optional() }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("client_groups").update({
    name: parsed.data.name, description: parsed.data.description || null, client_visible: form.get("client_visible") === "on",
  }).eq("id", parsed.data.id);
  if (error) return { error: error.code === "23505" ? "groups.errors.nameTaken" : "errors.forbidden" };
  revalidatePath(path(parsed.data.id));
  return { ok: true, message: "groups.saved" };
}

export async function setGroupMembersAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await requirePermission("clients.manage");
  const parsed = z.object({ id: uuid, clientIds: z.array(uuid).max(500) }).safeParse({ id: form.get("id"), clientIds: form.getAll("clientIds") });
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { data: current } = await supabase.from("client_group_members").select("client_id").eq("group_id", parsed.data.id);
  const have = new Set((current ?? []).map((c) => c.client_id)), want = new Set(parsed.data.clientIds);
  const add = [...want].filter((c) => !have.has(c)), remove = [...have].filter((c) => !want.has(c));
  if (add.length) {
    const { error } = await supabase.from("client_group_members").insert(add.map((client_id) => ({ group_id: parsed.data.id, client_id, organization_id: membership.organizationId })));
    if (error) return { error: "errors.forbidden" };
  }
  if (remove.length) await supabase.from("client_group_members").delete().eq("group_id", parsed.data.id).in("client_id", remove);
  revalidatePath(path(parsed.data.id));
  return { ok: true, message: "groups.membersSaved" };
}

/** Gruppenprogramm: dieselbe veröffentlichte Vorlage allen aktiven Mitgliedern zuweisen (ohne Doppelzuweisung). */
export async function assignGroupProgramAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership, user } = await requirePermission("training.manage");
  const parsed = z.object({ id: uuid, programId: uuid, start_date: iso }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { count } = await supabase.from("workout_program_versions").select("id", { count: "exact", head: true }).eq("program_id", parsed.data.programId).neq("status", "draft");
  if (!count) return { error: "training.assign.noPublished" };
  const ids = await memberIds(parsed.data.id);
  const { data: existing } = await supabase.from("program_assignments").select("client_id").eq("program_id", parsed.data.programId).in("client_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]).in("status", ["active", "scheduled"]);
  const skip = new Set((existing ?? []).map((e) => e.client_id));
  const today = new Date().toISOString().slice(0, 10);
  const rows = ids.filter((c) => !skip.has(c)).map((client_id) => ({
    organization_id: membership.organizationId, program_id: parsed.data.programId, client_id, start_date: parsed.data.start_date,
    status: parsed.data.start_date > today ? "scheduled" : "active", assigned_by: user.id,
  }));
  if (rows.length) {
    const { error } = await supabase.from("program_assignments").insert(rows);
    if (error) return { error: "errors.forbidden" };
  }
  revalidatePath(path(parsed.data.id));
  return { ok: true, message: "groups.bulkDone", data: { count: String(rows.length) } };
}

export async function groupTaskAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership, user } = await requireStaff();
  const parsed = z.object({ id: uuid, title: z.string().trim().min(1).max(200), description: z.string().trim().max(2000).optional(), due: iso.optional().or(z.literal("")) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const ids = await memberIds(parsed.data.id);
  if (!ids.length) return { error: "groups.errors.noMembers" };
  const { error } = await supabase.from("tasks").insert(ids.map((client_id) => ({
    organization_id: membership.organizationId, client_id, created_by: user.id, assignee_user_id: null, audience: "client",
    title: parsed.data.title, description: parsed.data.description || null, due_at: parsed.data.due ? `${parsed.data.due}T18:00:00Z` : null,
    source_type: "group", source_id: parsed.data.id,
  })));
  if (error) return { error: "errors.forbidden" };
  revalidatePath(path(parsed.data.id));
  return { ok: true, message: "groups.bulkDone", data: { count: String(ids.length) } };
}

export async function groupCheckinScheduleAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership, user } = await requirePermission("checkins.manage");
  const parsed = z.object({ id: uuid, templateId: uuid, interval: z.coerce.number().int().min(1).max(120), start_date: iso }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const ids = await memberIds(parsed.data.id);
  const { data: existing } = await supabase.from("checkin_schedules").select("client_id").eq("template_id", parsed.data.templateId).eq("active", true).in("client_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
  const skip = new Set((existing ?? []).map((e) => e.client_id));
  const rows = ids.filter((c) => !skip.has(c)).map((client_id) => ({
    organization_id: membership.organizationId, client_id, template_id: parsed.data.templateId, interval_days: parsed.data.interval, start_date: parsed.data.start_date, created_by: user.id,
  }));
  if (rows.length) {
    const { error } = await supabase.from("checkin_schedules").insert(rows);
    if (error) return { error: "errors.forbidden" };
  }
  revalidatePath(path(parsed.data.id));
  return { ok: true, message: "groups.bulkDone", data: { count: String(rows.length) } };
}

export async function createGroupEventAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await requireStaff();
  const parsed = z.object({
    id: uuid, title: z.string().trim().min(1).max(160), description: z.string().trim().max(2000).optional(),
    date: iso, time: z.string().regex(/^\d{2}:\d{2}$/), duration: z.coerce.number().int().min(10).max(720),
    location: z.string().trim().max(200).optional(), video_url: z.string().trim().max(500).regex(/^https:\/\//).optional().or(z.literal("")),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const d = parsed.data;
  const tz = await loadOrgTz(membership.organizationId);
  const start = zonedToUtc(`${d.date}T${d.time}`, tz);
  if (!start) return { error: "errors.validation" };
  const end = new Date(start.getTime() + d.duration * 60_000);
  const supabase = await createClient();
  const { error } = await supabase.from("group_events").insert({
    organization_id: membership.organizationId, group_id: d.id, title: d.title, description: d.description || null,
    starts_at: start.toISOString(), ends_at: end.toISOString(), location: d.location || null, video_url: d.video_url || null,
  });
  if (error) return { error: "errors.forbidden" };
  revalidatePath(path(d.id));
  return { ok: true, message: "groups.eventCreated" };
}

export async function cancelGroupEventAction(form: FormData) {
  await requireStaff();
  const id = uuid.parse(form.get("id")), groupId = uuid.parse(form.get("groupId"));
  const supabase = await createClient();
  await supabase.from("group_events").update({ cancelled_at: new Date().toISOString() }).eq("id", id);
  revalidatePath(path(groupId));
}

export async function createGroupChatAction(form: FormData) {
  const { membership } = await requirePermission("messages.use");
  const id = uuid.parse(form.get("id"));
  const supabase = await createClient();
  const { data: g } = await supabase.from("client_groups").select("name").eq("id", id).single();
  const { data: members } = await supabase.from("client_group_members").select("client_id, clients!inner(user_id)").eq("group_id", id);
  const clientIds = (members ?? []).filter((m) => (m.clients as unknown as { user_id: string | null }).user_id).map((m) => m.client_id);
  const { data: conv } = await supabase.rpc("create_group_conversation", { p_org: membership.organizationId, p_kind: "group", p_title: g?.name ?? "Gruppe", p_client_ids: clientIds, p_staff_ids: [] });
  revalidatePath(path(id));
  if (conv) {
    const { redirect } = await import("next/navigation");
    redirect(`/app/nachrichten/${conv}`);
  }
}

export async function createGroupSpaceAction(form: FormData) {
  const { membership, user } = await requirePermission("clients.manage");
  const id = uuid.parse(form.get("id"));
  const supabase = await createClient();
  const { data: g } = await supabase.from("client_groups").select("name").eq("id", id).single();
  await supabase.from("community_spaces").insert({ organization_id: membership.organizationId, name: (g?.name ?? "Gruppe").slice(0, 80), group_id: id, created_by: user.id });
  revalidatePath(path(id));
  revalidatePath("/app/community");
}
