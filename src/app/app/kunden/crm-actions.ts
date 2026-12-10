"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { CLIENT_STATUSES } from "@/lib/validation/clients";
import { CUSTOM_FIELD_TYPES, customFieldKey, parseCustomValue } from "@/lib/custom-fields";
import { planLimitError } from "@/lib/plan-limits";
import { requirePermission } from "@/server/auth";
import type { ActionState } from "@/lib/action-state";

// ---------------------------------------------------------------------
// Kundengruppen (clients.manage)
// ---------------------------------------------------------------------

export async function createGroupAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await requirePermission("clients.manage");
  const parsed = z.object({ name: z.string().trim().min(1).max(80) }).safeParse({ name: form.get("name") });
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("client_groups").insert({ organization_id: membership.organizationId, name: parsed.data.name });
  if (error) return { error: error.code === "23505" ? "clients.groups.exists" : "errors.generic" };
  revalidatePath("/app/kunden/gruppen");
  return { ok: true, message: "clients.groups.created" };
}

export async function deleteGroupAction(groupId: string) {
  await requirePermission("clients.manage");
  const id = z.uuid().safeParse(groupId);
  if (!id.success) return;
  const supabase = await createClient();
  await supabase.from("client_groups").delete().eq("id", id.data);
  revalidatePath("/app/kunden/gruppen");
}

/** Gruppenzugehörigkeit eines Kunden setzen (Checkbox-Liste). */
export async function setClientGroupsAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await requirePermission("clients.manage");
  const parsed = z.object({ clientId: z.uuid(), groups: z.array(z.uuid()).max(100) })
    .safeParse({ clientId: form.get("clientId"), groups: form.getAll("group") });
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { data: current } = await supabase.from("client_group_members").select("group_id").eq("client_id", parsed.data.clientId);
  const have = new Set((current ?? []).map((r) => r.group_id));
  const want = new Set(parsed.data.groups);
  const add = [...want].filter((g) => !have.has(g)).map((g) => ({ group_id: g, client_id: parsed.data.clientId, organization_id: membership.organizationId }));
  const remove = [...have].filter((g) => !want.has(g));
  if (add.length) { const { error } = await supabase.from("client_group_members").insert(add); if (error) return { error: "errors.forbidden" }; }
  if (remove.length) await supabase.from("client_group_members").delete().eq("client_id", parsed.data.clientId).in("group_id", remove);
  revalidatePath(`/app/kunden/${parsed.data.clientId}`);
  return { ok: true, message: "common.savedSuccess" };
}

// ---------------------------------------------------------------------
// Sammelaktionen (clients.manage, je Kunde zusätzlich RLS)
// ---------------------------------------------------------------------

const bulkSchema = z.object({
  ids: z.array(z.uuid()).min(1).max(100),
  action: z.string().regex(/^(status:[a-z]+|group_add:[0-9a-f-]{36}|group_remove:[0-9a-f-]{36}|tag_add)$/),
  tag: z.string().trim().max(40).optional(),
});

export async function bulkClientsAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await requirePermission("clients.manage");
  const parsed = bulkSchema.safeParse({ ids: form.getAll("ids"), action: form.get("bulk_action"), tag: form.get("tag") ?? undefined });
  if (!parsed.success) return { error: parsed.error.issues.some((i) => i.path[0] === "ids") ? "clients.bulk.noneSelected" : "errors.validation" };
  const { ids, action, tag } = parsed.data;
  const supabase = await createClient();
  let failed = 0;
  if (action.startsWith("status:")) {
    const status = z.enum(CLIENT_STATUSES).safeParse(action.slice(7));
    if (!status.success) return { error: "errors.validation" };
    for (const id of ids) {
      const { error } = await supabase.from("clients").update({ status: status.data, archived_at: status.data === "archived" ? new Date().toISOString() : null }).eq("id", id);
      if (error) { failed++; if (planLimitError(error.message)) return { error: "billing.errors.limitClients" }; }
    }
  } else if (action.startsWith("group_add:")) {
    const rows = ids.map((id) => ({ group_id: action.slice(10), client_id: id, organization_id: membership.organizationId }));
    const { error } = await supabase.from("client_group_members").upsert(rows, { onConflict: "group_id,client_id", ignoreDuplicates: true });
    if (error) return { error: "errors.forbidden" };
  } else if (action.startsWith("group_remove:")) {
    await supabase.from("client_group_members").delete().eq("group_id", action.slice(13)).in("client_id", ids);
  } else {
    if (!tag) return { error: "clients.bulk.tagRequired" };
    const { data } = await supabase.from("clients").select("id, tags").in("id", ids);
    for (const c of data ?? []) {
      if (c.tags.includes(tag) || c.tags.length >= 20) continue;
      const { error } = await supabase.from("clients").update({ tags: [...c.tags, tag] }).eq("id", c.id);
      if (error) failed++;
    }
  }
  revalidatePath("/app/kunden");
  return failed ? { error: "clients.bulk.partial" } : { ok: true, message: "clients.bulk.done" };
}

// ---------------------------------------------------------------------
// Benutzerdefinierte Felder (Definition: organization.manage; Werte: clients.manage)
// ---------------------------------------------------------------------

export async function createCustomFieldAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await requirePermission("organization.manage");
  const parsed = z.object({
    label: z.string().trim().min(1).max(80),
    field_type: z.enum(CUSTOM_FIELD_TYPES),
    options: z.string().max(1000).optional(),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const options = parsed.data.field_type === "select"
    ? Array.from(new Set((parsed.data.options ?? "").split(",").map((o) => o.trim()).filter(Boolean))).slice(0, 30)
    : [];
  if (parsed.data.field_type === "select" && options.length < 2) return { error: "clients.fields.optionsRequired" };
  const supabase = await createClient();
  const { count } = await supabase.from("custom_field_definitions").select("id", { count: "exact", head: true }).eq("organization_id", membership.organizationId);
  if ((count ?? 0) >= 30) return { error: "clients.fields.tooMany" };
  const { error } = await supabase.from("custom_field_definitions").insert({
    organization_id: membership.organizationId, entity: "client", key: customFieldKey(parsed.data.label),
    label: parsed.data.label, field_type: parsed.data.field_type, options, sort_order: count ?? 0,
  });
  if (error) return { error: error.code === "23505" ? "clients.fields.exists" : "errors.generic" };
  revalidatePath("/app/kunden/felder");
  return { ok: true, message: "clients.fields.created" };
}

export async function deleteCustomFieldAction(fieldId: string) {
  await requirePermission("organization.manage");
  const id = z.uuid().safeParse(fieldId);
  if (!id.success) return;
  const supabase = await createClient();
  await supabase.from("custom_field_definitions").delete().eq("id", id.data);
  revalidatePath("/app/kunden/felder");
}

/** Feldwerte eines Kunden speichern; nur definierte Felder, typgeprüft. Werte gelöschter Felder bleiben unberührt. */
export async function saveCustomValuesAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await requirePermission("clients.manage");
  const clientId = z.uuid().safeParse(form.get("clientId"));
  if (!clientId.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const [{ data: defs }, { data: client }] = await Promise.all([
    supabase.from("custom_field_definitions").select("key, field_type, options").eq("organization_id", membership.organizationId).eq("entity", "client"),
    supabase.from("clients").select("custom_fields").eq("id", clientId.data).maybeSingle(),
  ]);
  if (!client) return { error: "errors.forbidden" };
  const values: Record<string, string | number | boolean> = { ...((client.custom_fields as Record<string, string | number | boolean>) ?? {}) };
  for (const d of defs ?? []) {
    const r = parseCustomValue(d.field_type, d.options, form.get(`cf_${d.key}`));
    if (!r.ok) return { error: "clients.fields.invalidValue" };
    if (r.value === null) delete values[d.key]; else values[d.key] = r.value;
  }
  const { error } = await supabase.from("clients").update({ custom_fields: values }).eq("id", clientId.data);
  if (error) return { error: "errors.generic" };
  revalidatePath(`/app/kunden/${clientId.data}`);
  return { ok: true, message: "common.savedSuccess" };
}
