import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

export type LibraryKind = Database["public"]["Enums"]["library_kind"];
export type LibraryStatus = Database["public"]["Enums"]["library_status"];
export type LibraryAudience = Database["public"]["Enums"]["library_audience"];
export const LIBRARY_KINDS: LibraryKind[] = ["file", "article", "link", "video"];
export const LIBRARY_STATUSES: LibraryStatus[] = ["draft", "published", "archived"];
export const LIBRARY_AUDIENCES: LibraryAudience[] = ["all_clients", "selected", "team"];

const LIST_COLUMNS = "id, kind, title, description, category, tags, status, audience, available_from, require_ack, version, updated_at, published_at, file_id, file_name, url";

/** Entfernt Zeichen, die in PostgREST-Filtern Bedeutung haben. */
export const searchTerm = (q?: string | null) => (q ?? "").replace(/[%_,()*\\.:"']/g, " ").trim().slice(0, 80);

export interface LibraryFilter { q?: string; category?: string; kind?: LibraryKind; status?: LibraryStatus; tag?: string }

export async function loadLibraryItems(orgId: string, filter: LibraryFilter = {}) {
  const supabase = await createClient();
  let req = supabase.from("library_items").select(LIST_COLUMNS).eq("organization_id", orgId);
  const q = searchTerm(filter.q);
  if (q) req = req.or(`title.ilike.%${q}%,description.ilike.%${q}%,category.ilike.%${q}%`);
  if (filter.category) req = req.eq("category", filter.category);
  if (filter.kind) req = req.eq("kind", filter.kind);
  if (filter.status) req = req.eq("status", filter.status);
  if (filter.tag) req = req.contains("tags", [filter.tag]);
  const { data } = await req.order("updated_at", { ascending: false }).limit(200);
  return data ?? [];
}

/** Vorhandene Kategorien und Tags (für Filter und Vorschläge). */
export async function loadLibraryFacets(orgId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("library_items").select("category, tags").eq("organization_id", orgId).limit(1000);
  const categories = new Set<string>();
  const tags = new Set<string>();
  for (const r of data ?? []) {
    if (r.category) categories.add(r.category);
    for (const t of r.tags) tags.add(t);
  }
  const sort = (s: Set<string>) => [...s].sort((a, b) => a.localeCompare(b, "de"));
  return { categories: sort(categories), tags: sort(tags) };
}

export async function loadLibraryItem(id: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("library_items").select(`${LIST_COLUMNS}, organization_id, body, created_by`).eq("id", id).maybeSingle();
  return data;
}

/** Empfänger eines Eintrags (für Lesestatus): alle aktiven Kunden bzw. Ziel-Kunden und -Gruppen. */
export async function loadLibraryAudience(item: { id: string; organization_id: string; audience: LibraryAudience; version: number }) {
  const supabase = await createClient();
  const [{ data: targets }, { data: reads }] = await Promise.all([
    supabase.from("library_item_targets").select("client_id, group_id").eq("item_id", item.id),
    supabase.from("library_reads").select("client_id, version, read_at, acknowledged_at, acknowledged_version").eq("item_id", item.id),
  ]);
  const clientIds = new Set((targets ?? []).flatMap((t) => (t.client_id ? [t.client_id] : [])));
  const groupIds = (targets ?? []).flatMap((t) => (t.group_id ? [t.group_id] : []));
  if (groupIds.length) {
    const { data: gm } = await supabase.from("client_group_members").select("client_id").in("group_id", groupIds);
    for (const m of gm ?? []) clientIds.add(m.client_id);
  }
  let recipients: { id: string; first_name: string; last_name: string }[] = [];
  if (item.audience !== "team") {
    let req = supabase.from("clients").select("id, first_name, last_name").eq("organization_id", item.organization_id)
      .not("status", "in", "(archived,cancelled,prospect)").order("first_name").limit(500);
    if (item.audience === "selected") req = req.in("id", clientIds.size ? [...clientIds] : ["00000000-0000-0000-0000-000000000000"]);
    recipients = (await req).data ?? [];
  }
  const readMap = new Map((reads ?? []).map((r) => [r.client_id, r]));
  return {
    targets: { clients: [...(targets ?? []).flatMap((t) => (t.client_id ? [t.client_id] : []))], groups: groupIds },
    recipients: recipients.map((c) => {
      const r = readMap.get(c.id);
      return {
        id: c.id, name: `${c.first_name} ${c.last_name}`.trim(),
        readAt: r?.read_at ?? null,
        readCurrent: r ? r.version === item.version : false,
        ackAt: r?.acknowledged_at ?? null,
        ackCurrent: r ? r.acknowledged_version === item.version : false,
      };
    }),
  };
}

export async function loadLibraryVersions(itemId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("library_item_versions").select("id, version, title, file_id, created_at").eq("item_id", itemId).order("version", { ascending: false });
  return data ?? [];
}

/** Lesestatistik je Eintrag (gelesen / bestätigt in aktueller Version). */
export async function loadReadCounts(itemIds: string[]) {
  if (!itemIds.length) return new Map<string, { read: number; ack: number }>();
  const supabase = await createClient();
  const { data } = await supabase.from("library_reads").select("item_id, version, acknowledged_version, library_items!inner(version)").in("item_id", itemIds).limit(5000);
  const map = new Map<string, { read: number; ack: number }>();
  for (const r of data ?? []) {
    const current = (r.library_items as unknown as { version: number }).version;
    const e = map.get(r.item_id) ?? { read: 0, ack: 0 };
    if (r.version === current) e.read += 1;
    if (r.acknowledged_version === current) e.ack += 1;
    map.set(r.item_id, e);
  }
  return map;
}

/** Kundensicht: freigegebene Einträge (RLS filtert Zielgruppe, Status, Freigabezeitpunkt). */
export async function loadClientLibrary(orgId: string, clientId: string, filter: { q?: string; category?: string } = {}) {
  const supabase = await createClient();
  let req = supabase.from("library_items").select("id, kind, title, description, category, tags, require_ack, version, published_at, available_from").eq("organization_id", orgId).eq("status", "published");
  const q = searchTerm(filter.q);
  if (q) req = req.or(`title.ilike.%${q}%,description.ilike.%${q}%,category.ilike.%${q}%`);
  if (filter.category) req = req.eq("category", filter.category);
  const [{ data: items }, { data: reads }] = await Promise.all([
    req.order("published_at", { ascending: false }).limit(200),
    supabase.from("library_reads").select("item_id, version, acknowledged_version").eq("client_id", clientId),
  ]);
  const readMap = new Map((reads ?? []).map((r) => [r.item_id, r]));
  return (items ?? []).map((i) => {
    const r = readMap.get(i.id);
    return { ...i, isNew: !r || r.version !== i.version, needsAck: i.require_ack && r?.acknowledged_version !== i.version };
  });
}

/** Anzahl ungelesener bzw. zu bestätigender Einträge (für Kunden-Startseite). */
export async function countClientLibraryOpen(orgId: string, clientId: string) {
  const items = await loadClientLibrary(orgId, clientId);
  return { unread: items.filter((i) => i.isNew).length, needsAck: items.filter((i) => i.needsAck).length };
}

/** Auswahl für Zielgruppen im Formular. */
export async function loadTargetOptions(orgId: string) {
  const supabase = await createClient();
  const [{ data: clients }, { data: groups }] = await Promise.all([
    supabase.from("clients").select("id, first_name, last_name").eq("organization_id", orgId).not("status", "in", "(archived,cancelled,prospect)").order("first_name").limit(500),
    supabase.from("client_groups").select("id, name").eq("organization_id", orgId).order("name"),
  ]);
  return {
    clients: (clients ?? []).map((c) => ({ id: c.id, name: `${c.first_name} ${c.last_name}`.trim() })),
    groups: groups ?? [],
  };
}
