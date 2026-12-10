"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient, requirePermission } from "@/server/auth";
import { loadOrgTz } from "@/server/calendar";
import { BUCKET } from "@/server/files";
import { zonedToUtc } from "@/lib/calendar";
import { normalizeHttpsUrl, parseTags } from "@/lib/library";
import { planLimitError } from "@/lib/plan-limits";
import type { ActionState } from "@/lib/action-state";

const KINDS = ["file", "article", "link", "video"] as const;
const STATUSES = ["draft", "published", "archived"] as const;
const AUDIENCES = ["all_clients", "selected", "team"] as const;

function mapError(message?: string) {
  const m = message ?? "";
  if (m.includes("library_items_publishable")) return "library.errors.incomplete";
  if (m.includes("library_target_org_mismatch")) return "errors.forbidden";
  return planLimitError(m) ?? "errors.generic";
}

const text = (form: FormData, key: string) => {
  const v = form.get(key);
  return typeof v === "string" ? v.trim() : "";
};

export async function saveLibraryItemAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership, user } = await requirePermission("library.manage");
  const supabase = await createClient();
  const parsed = z.object({
    id: z.union([z.literal(""), z.uuid()]),
    kind: z.enum(KINDS),
    title: z.string().min(1).max(160),
    description: z.string().max(1000),
    category: z.string().max(60),
    body: z.string().max(50000),
    status: z.enum(STATUSES),
    audience: z.enum(AUDIENCES),
  }).safeParse({
    id: text(form, "id"), kind: text(form, "kind"), title: text(form, "title"), description: text(form, "description"),
    category: text(form, "category"), body: typeof form.get("body") === "string" ? (form.get("body") as string).replace(/\r\n/g, "\n").trim() : "",
    status: text(form, "status"), audience: text(form, "audience"),
  });
  if (!parsed.success) return { error: "library.errors.invalid", fieldErrors: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), "library.errors.invalid"])) };
  const d = parsed.data;
  const tags = parseTags(text(form, "tags"));
  if (!tags) return { error: "library.errors.tags", fieldErrors: { tags: "library.errors.tags" } };
  const rawUrl = text(form, "url");
  const url = rawUrl ? normalizeHttpsUrl(rawUrl) : null;
  if (rawUrl && !url) return { error: "library.errors.url", fieldErrors: { url: "library.errors.url" } };
  const rawFrom = text(form, "availableFrom");
  let availableFrom: string | null = null;
  if (rawFrom) {
    const dt = zonedToUtc(rawFrom, await loadOrgTz(membership.organizationId));
    if (!dt) return { error: "library.errors.invalid", fieldErrors: { availableFrom: "library.errors.invalid" } };
    availableFrom = dt.toISOString();
  }
  const ids = (key: string) => form.getAll(key).filter((v): v is string => typeof v === "string" && z.uuid().safeParse(v).success).slice(0, 500);
  const targetClients = d.audience === "selected" ? ids("targetClient") : [];
  const targetGroups = d.audience === "selected" ? ids("targetGroup") : [];
  if (d.audience === "selected" && d.status === "published" && !targetClients.length && !targetGroups.length) {
    return { error: "library.errors.noTargets" };
  }

  const values = {
    title: d.title, description: d.description || null, category: d.category || null, tags,
    body: d.kind === "article" ? d.body || null : null,
    url: d.kind === "link" || d.kind === "video" ? url : null,
    status: d.status, audience: d.audience, available_from: availableFrom,
    require_ack: d.audience !== "team" && form.get("requireAck") === "on",
  };

  let itemId = d.id;
  if (itemId) {
    const { data, error } = await supabase.from("library_items").update(values).eq("id", itemId).select("id");
    if (error || !data?.length) return { error: error ? mapError(error.message) : "errors.forbidden" };
  } else {
    itemId = randomUUID();
    const { error } = await supabase.from("library_items").insert({ ...values, id: itemId, kind: d.kind, organization_id: membership.organizationId, created_by: user.id });
    if (error) return { error: mapError(error.message) };
  }

  // Zielgruppe synchronisieren
  const del = await supabase.from("library_item_targets").delete().eq("item_id", itemId);
  if (del.error) return { error: "errors.generic" };
  const rows = [
    ...targetClients.map((client_id) => ({ item_id: itemId, organization_id: membership.organizationId, client_id })),
    ...targetGroups.map((group_id) => ({ item_id: itemId, organization_id: membership.organizationId, group_id })),
  ];
  if (rows.length) {
    const ins = await supabase.from("library_item_targets").insert(rows);
    if (ins.error) return { error: mapError(ins.error.message) };
  }

  revalidatePath("/app/bibliothek");
  if (!d.id) redirect(`/app/bibliothek/${itemId}?gespeichert=1`);
  revalidatePath(`/app/bibliothek/${itemId}`);
  return { ok: true, message: "library.saved" };
}

export async function deleteLibraryItemAction(id: string) {
  await requirePermission("library.manage");
  if (!z.uuid().safeParse(id).success) return { ok: false as const, error: "errors.validation" };
  const supabase = await createClient();
  // Dateien (alle Versionen) zuerst aus dem Speicher entfernen; Metadaten folgen per Kaskade
  const { data: files } = await supabase.from("files").select("path").eq("library_item_id", id);
  if (files?.length) {
    const rm = await supabase.storage.from(BUCKET).remove(files.map((f) => f.path));
    if (rm.error) return { ok: false as const, error: "errors.generic" };
  }
  const { data, error } = await supabase.from("library_items").delete().eq("id", id).select("id");
  if (error || !data?.length) return { ok: false as const, error: "errors.forbidden" };
  revalidatePath("/app/bibliothek");
  redirect("/app/bibliothek?geloescht=1");
}

/** Kunde: Eintrag als gelesen markieren bzw. Lesebestätigung abgeben. */
export async function markLibraryReadAction(id: string, acknowledge: boolean) {
  await requireClient();
  if (!z.uuid().safeParse(id).success) return { ok: false as const, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_library_read", { p_item: id, p_ack: acknowledge });
  if (error) return { ok: false as const, error: "errors.forbidden" };
  if (acknowledge) revalidatePath(`/kunde/dokumente/${id}`);
  revalidatePath("/kunde/dokumente");
  return { ok: true as const };
}
