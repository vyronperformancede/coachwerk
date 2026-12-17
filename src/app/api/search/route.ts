import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getActiveMembership, getPermissions } from "@/server/auth";
import { loadOrgFeatures } from "@/server/billing";
import { signAvatars } from "@/server/avatars";
import { getLocale } from "@/i18n/server";
import { rateLimit } from "@/lib/rate-limit";
import { SEARCH_MAX, SEARCH_MIN, searchTerms, type SearchHit } from "@/lib/search";
import { exerciseName } from "@/lib/exercise-name";

const PER_GROUP = 5;
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

/**
 * Globale Suche im Portal. Liest ausschließlich mit der Sitzung der Person (RLS entscheidet über die Sichtbarkeit);
 * Bereiche ohne Berechtigung oder Tariffunktion werden gar nicht abgefragt.
 * Suchbegriffe stehen nur in der Anfrage (GET, same-origin), werden nicht protokolliert.
 */
export async function GET(request: NextRequest) {
  const parsed = z.object({ q: z.string().trim().min(SEARCH_MIN).max(SEARCH_MAX), area: z.enum(["coach", "client"]) })
    .safeParse({ q: request.nextUrl.searchParams.get("q") ?? "", area: request.nextUrl.searchParams.get("area") ?? "" });
  if (!parsed.success) return json({ hits: [] });
  // Nur aus der eigenen Oberfläche (fetch setzt Sec-Fetch-Site); verhindert Einbettung von außen
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return json({ error: "errors.forbidden" }, 403);

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return json({ error: "errors.forbidden" }, 401);
  if (!rateLimit(`search:${auth.user.id}`, 60, 60_000)) return json({ error: "errors.rateLimited" }, 429);

  const terms = searchTerms(parsed.data.q);
  if (terms.length === 0 || terms.join("").length < SEARCH_MIN) return json({ hits: [] });
  const membership = await getActiveMembership(parsed.data.area === "coach" ? "staff" : "client");
  if (!membership) return json({ error: "errors.forbidden" }, 403);
  const org = membership.organizationId;
  const like = (cols: string[], term: string) => cols.map((c) => `${c}.ilike.%${term}%`).join(",");
  const base = parsed.data.area === "coach" ? "/app" : "/kunde";

  /** Nachrichten in Unterhaltungen, in denen die Person Mitglied ist (RLS) */
  const messages = async (): Promise<SearchHit[]> => {
    let q = supabase.from("messages").select("id, conversation_id, body, created_at").is("deleted_at", null);
    for (const term of terms) q = q.ilike("body", `%${term}%`);
    const { data } = await q.order("created_at", { ascending: false }).limit(PER_GROUP);
    return (data ?? []).map((m) => ({ group: "messages", id: m.id, title: snippet(m.body ?? "", terms[0]), at: m.created_at, href: `${base}/nachrichten/${m.conversation_id}#msg-${m.id}` }));
  };

  if (parsed.data.area === "client") {
    return json({ hits: await messages() });
  }

  const [permissions, features, locale] = await Promise.all([getPermissions(org), loadOrgFeatures(org), getLocale()]);
  const tasks: Promise<SearchHit[]>[] = [];

  if (permissions.has("clients.view_all") || permissions.has("clients.view_assigned")) {
    tasks.push((async () => {
      let q = supabase.from("clients").select("id, first_name, last_name, email, client_number, avatar_file_id").eq("organization_id", org).is("archived_at", null);
      const num = terms.length === 1 && /^\d{1,9}$/.test(terms[0]) ? Number(terms[0]) : null;
      if (num !== null) q = q.eq("client_number", num);
      else for (const term of terms) q = q.or(like(["first_name", "last_name", "email"], term));
      const { data } = await q.order("last_name").order("first_name").limit(PER_GROUP);
      const avatars = await signAvatars((data ?? []).map((c) => c.avatar_file_id), supabase);
      return (data ?? []).map((c) => ({
        group: "clients", id: c.id, title: `${c.first_name} ${c.last_name}`.trim(), subtitle: c.email ?? `#${c.client_number}`,
        href: `/app/kunden/${c.id}`, avatar: c.avatar_file_id ? avatars.get(c.avatar_file_id) ?? null : null,
      }));
    })());
  }
  if (permissions.has("leads.manage") && features.has("crm")) {
    tasks.push((async () => {
      let q = supabase.from("leads").select("id, first_name, last_name, email").eq("organization_id", org);
      for (const term of terms) q = q.or(like(["first_name", "last_name", "email"], term));
      const { data } = await q.order("created_at", { ascending: false }).limit(PER_GROUP);
      return (data ?? []).map((l) => ({ group: "leads", id: l.id, title: `${l.first_name ?? ""} ${l.last_name ?? ""}`.trim() || (l.email ?? ""), subtitle: l.email, href: `/app/interessenten/${l.id}` }));
    })());
  }
  tasks.push((async () => {
    let q = supabase.from("workout_programs").select("id, name, is_template, client_id").eq("organization_id", org).is("archived_at", null);
    for (const term of terms) q = q.ilike("name", `%${term}%`);
    const { data } = await q.order("updated_at", { ascending: false }).limit(PER_GROUP);
    return (data ?? []).map((p) => ({ group: "programs", id: p.id, title: p.name, badge: p.is_template ? "template" : p.client_id ? "clientPlan" : null, href: `/app/training/${p.id}` }));
  })());
  tasks.push((async () => {
    let q = supabase.from("exercises").select("id, name_de, name_en, name_tr, organization_id").or(`organization_id.is.null,organization_id.eq.${org}`).is("archived_at", null);
    for (const term of terms) q = q.or(like(["name_de", "name_en", "name_tr"], term));
    const { data } = await q.order("name_de").limit(PER_GROUP);
    return (data ?? []).map((e) => ({ group: "exercises", id: e.id, title: exerciseName(e, locale), href: `/app/training/uebungen/${e.id}` }));
  })());
  if (features.has("nutrition")) {
    tasks.push((async () => {
      let q = supabase.from("nutrition_plans").select("id, name, is_template, client_id").eq("organization_id", org).is("archived_at", null);
      for (const term of terms) q = q.ilike("name", `%${term}%`);
      const { data } = await q.order("updated_at", { ascending: false }).limit(PER_GROUP);
      return (data ?? []).map((p) => ({ group: "nutritionPlans", id: p.id, title: p.name, badge: p.is_template ? "template" : p.client_id ? "clientPlan" : null, href: `/app/ernaehrung/${p.id}` }));
    })());
    tasks.push((async () => {
      let q = supabase.from("recipes").select("id, name").eq("organization_id", org).is("archived_at", null);
      for (const term of terms) q = q.ilike("name", `%${term}%`);
      const { data } = await q.order("name").limit(PER_GROUP);
      return (data ?? []).map((r) => ({ group: "recipes", id: r.id, title: r.name, href: `/app/ernaehrung/rezepte/${r.id}` }));
    })());
  }
  if (permissions.has("messages.use")) tasks.push(messages());

  const settled = await Promise.allSettled(tasks);
  const hits = settled.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
  return json({ hits });
}

/** Ausschnitt um den ersten Treffer (max. ~90 Zeichen), Zeilenumbrüche entfernt. */
function snippet(body: string, term: string): string {
  const text = body.replace(/\s+/g, " ").trim();
  const i = text.toLowerCase().indexOf(term.toLowerCase());
  if (text.length <= 90) return text;
  const start = Math.max(0, i - 30);
  return `${start > 0 ? "…" : ""}${text.slice(start, start + 90)}${start + 90 < text.length ? "…" : ""}`;
}
