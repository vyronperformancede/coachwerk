"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { loadOrgTz } from "@/server/calendar";
import { zonedToUtc } from "@/lib/calendar";
import type { ActionState } from "@/lib/action-state";
import type { Json } from "@/lib/supabase/database.types";
import { fromTemplate, ROADMAP_KINDS, toTemplate, type RoadmapKind, type TemplateItem } from "@/lib/roadmap";

const uuid = z.string().uuid();
const iso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const optUuid = z.preprocess((v) => (v === "" || v == null ? null : v), uuid.nullable());
const optIso = z.preprocess((v) => (v === "" || v == null ? null : v), iso.nullable());

const itemSchema = z.object({
  clientId: uuid,
  kind: z.enum(ROADMAP_KINDS),
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(2000).optional(),
  start_date: iso,
  end_date: optIso,
  visible_to_client: z.boolean(),
  library_item_id: optUuid,
  program_id: optUuid,
  nutrition_plan_id: optUuid,
});

const path = (clientId: string) => `/app/kunden/${clientId}/roadmap`;

export async function addRoadmapItemAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership, user, permissions } = await requireStaff();
  const parsed = itemSchema.safeParse({ ...Object.fromEntries(form), visible_to_client: form.get("visible_to_client") === "on" });
  if (!parsed.success) return { error: "errors.validation" };
  const d = parsed.data;
  if (d.end_date && d.end_date < d.start_date) return { error: "roadmap.errors.endBeforeStart" };
  if (d.kind === "content" && !d.library_item_id) return { error: "roadmap.errors.contentRequired" };
  const supabase = await createClient();
  const { error } = await supabase.from("roadmap_items").insert({
    organization_id: membership.organizationId, client_id: d.clientId, kind: d.kind, title: d.title, description: d.description || null,
    start_date: d.start_date, end_date: d.end_date, visible_to_client: d.visible_to_client,
    library_item_id: d.kind === "content" ? d.library_item_id : null, program_id: d.kind === "training_block" ? d.program_id : null,
    nutrition_plan_id: d.kind === "nutrition_phase" ? d.nutrition_plan_id : null, created_by: user.id,
  });
  if (error) return { error: "errors.forbidden" };
  // Zeitgesteuerte Freischaltung: Inhalt ab Startdatum für diesen Kunden freigeben
  if (d.kind === "content" && d.library_item_id) {
    if (!permissions.has("library.manage")) return { ok: true, message: "roadmap.contentNoPermission" };
    const tz = await loadOrgTz(membership.organizationId);
    const at = zonedToUtc(`${d.start_date}T00:00`, tz)?.toISOString() ?? null;
    const { data: item } = await supabase.from("library_items").select("audience").eq("id", d.library_item_id).maybeSingle();
    if (item?.audience === "selected") {
      await supabase.from("library_item_targets").delete().eq("item_id", d.library_item_id).eq("client_id", d.clientId);
      await supabase.from("library_item_targets").insert({ item_id: d.library_item_id, organization_id: membership.organizationId, client_id: d.clientId, available_from: at });
      revalidatePath(path(d.clientId));
      return { ok: true, message: "roadmap.contentScheduled" };
    }
    revalidatePath(path(d.clientId));
    return { ok: true, message: "roadmap.contentAllClients" };
  }
  revalidatePath(path(d.clientId));
  return { ok: true, message: "roadmap.added" };
}

export async function setRoadmapStatusAction(form: FormData) {
  await requireStaff();
  const id = uuid.parse(form.get("id"));
  const clientId = uuid.parse(form.get("clientId"));
  const status = z.enum(["planned", "done", "skipped"]).parse(form.get("status"));
  const supabase = await createClient();
  await supabase.from("roadmap_items").update({ status }).eq("id", id);
  revalidatePath(path(clientId));
}

export async function deleteRoadmapItemAction(form: FormData) {
  await requireStaff();
  const id = uuid.parse(form.get("id"));
  const clientId = uuid.parse(form.get("clientId"));
  const supabase = await createClient();
  await supabase.from("roadmap_items").delete().eq("id", id);
  revalidatePath(path(clientId));
}

export async function applyRoadmapTemplateAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership, user } = await requireStaff();
  const parsed = z.object({ clientId: uuid, templateId: uuid, start: iso }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { data: tpl } = await supabase.from("roadmap_templates").select("items").eq("id", parsed.data.templateId).maybeSingle();
  if (!tpl) return { error: "errors.forbidden" };
  const rows = fromTemplate(tpl.items as unknown as TemplateItem[], parsed.data.start).filter((r) => (ROADMAP_KINDS as readonly string[]).includes(r.kind) && r.kind !== "content")
    .map((r) => ({ ...r, kind: r.kind as RoadmapKind, title: String(r.title).slice(0, 160), organization_id: membership.organizationId, client_id: parsed.data.clientId, created_by: user.id }));
  if (!rows.length) return { error: "roadmap.errors.emptyTemplate" };
  const { error } = await supabase.from("roadmap_items").insert(rows);
  if (error) return { error: "errors.forbidden" };
  revalidatePath(path(parsed.data.clientId));
  return { ok: true, message: "roadmap.templateApplied" };
}

export async function saveRoadmapTemplateAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership, user } = await requireStaff();
  const parsed = z.object({ clientId: uuid, name: z.string().trim().min(1).max(120), description: z.string().trim().max(1000).optional() }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { data: items } = await supabase.from("roadmap_items").select("kind, title, description, start_date, end_date").eq("client_id", parsed.data.clientId).order("start_date").limit(100);
  const tpl = toTemplate((items ?? []).map((i) => ({ ...i, kind: i.kind as RoadmapKind })));
  if (!tpl.length) return { error: "roadmap.errors.emptyTemplate" };
  const { error } = await supabase.from("roadmap_templates").insert({
    organization_id: membership.organizationId, name: parsed.data.name, description: parsed.data.description || null, items: tpl as unknown as NonNullable<Json>, created_by: user.id,
  });
  if (error) return { error: "errors.forbidden" };
  revalidatePath("/app/roadmap-vorlagen");
  return { ok: true, message: "roadmap.templateSaved" };
}

export async function deleteRoadmapTemplateAction(form: FormData) {
  await requireStaff();
  const supabase = await createClient();
  await supabase.from("roadmap_templates").delete().eq("id", uuid.parse(form.get("id")));
  revalidatePath("/app/roadmap-vorlagen");
}
