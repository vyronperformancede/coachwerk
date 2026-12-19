import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

/**
 * Konto sofort löschen (Selbstbedienung, App-Store-Vorgabe 5.1.1(v)).
 *
 * - Eigene Bereiche (Selbst-Tracker-Bereich, eigene Coach-Organisation ohne weitere Mitglieder) werden samt Daten gelöscht.
 * - Coaching-Daten bei einem fremden Coach bleiben beim Coach (er ist Verantwortlicher); er erhält dazu eine Löschanfrage.
 * - Gesperrt, solange ein Stripe-Abo eines eigenen Bereichs sich noch automatisch verlängert, oder solange die eigene
 *   Coach-Organisation noch Team oder Kunden hat. Plattform-Admins können sich nicht selbst löschen.
 * Läuft immer mit dem Service-Client – Aufrufer prüfen vorher, wer gelöscht wird (eigene Person oder Super-Admin).
 */
type Db = SupabaseClient<Database>;

export type DeletionBlock =
  | { kind: "subscription"; personal: boolean }
  | { kind: "members"; orgName: string; count: number }
  | { kind: "admin" };

export type DeletionStatus = { blocks: DeletionBlock[]; ownedOrgs: string[]; clientOrgs: { orgId: string; clientId: string | null }[] };

const RENEWING = new Set(["active", "trialing", "past_due", "unpaid", "paused", "incomplete"]);

export async function loadDeletionStatus(db: Db, userId: string): Promise<DeletionStatus> {
  const blocks: DeletionBlock[] = [];
  const ownedOrgs: string[] = [];
  const clientOrgs: { orgId: string; clientId: string | null }[] = [];

  const { data: admin } = await db.from("platform_admins").select("user_id").eq("user_id", userId).maybeSingle();
  if (admin) blocks.push({ kind: "admin" });

  const { data: memberships } = await db.from("organization_members").select("organization_id, role, organizations(id, name, kind)").eq("user_id", userId);
  for (const m of memberships ?? []) {
    const org = m.organizations as unknown as { id: string; name: string; kind: string } | null;
    if (!org) continue;
    if (ownedOrgs.includes(org.id)) continue;
    // Selbst-Tracker-Bereich (kind personal) gehört allein der Person, auch wenn sie dort als "client" geführt wird
    if (m.role === "client" && org.kind !== "personal") {
      const { data: c } = await db.from("clients").select("id").eq("organization_id", org.id).eq("user_id", userId).maybeSingle();
      clientOrgs.push({ orgId: org.id, clientId: c?.id ?? null });
      continue;
    }
    if (m.role !== "owner" && org.kind !== "personal") continue; // angestellte Coaches: nur die Mitgliedschaft fällt weg
    if (org.kind === "personal") {
      // Sicherheitsnetz: Bereich mit weiteren Mitgliedern nie mitlöschen, nur die eigene Mitgliedschaft fällt weg
      const { count } = await db.from("organization_members").select("id", { count: "exact", head: true }).eq("organization_id", org.id).neq("user_id", userId);
      if ((count ?? 0) > 0) continue;
    } else {
      // Coach-Organisation: nur löschbar, wenn niemand sonst darin ist (Team oder nicht archivierte Kunden)
      const [{ count: members }, { count: clients }] = await Promise.all([
        db.from("organization_members").select("id", { count: "exact", head: true }).eq("organization_id", org.id).neq("user_id", userId).eq("status", "active"),
        db.from("clients").select("id", { count: "exact", head: true }).eq("organization_id", org.id).not("status", "in", "(archived,cancelled,completed)"),
      ]);
      const others = (members ?? 0) + (clients ?? 0);
      if (others > 0) { blocks.push({ kind: "members", orgName: org.name, count: others }); continue; }
    }
    ownedOrgs.push(org.id);
    const { data: sub } = await db.from("subscriptions").select("status, stripe_subscription_id, cancel_at_period_end").eq("organization_id", org.id).maybeSingle();
    if (sub?.stripe_subscription_id && RENEWING.has(sub.status) && !sub.cancel_at_period_end) blocks.push({ kind: "subscription", personal: org.kind === "personal" });
  }
  return { blocks, ownedOrgs, clientOrgs };
}

export async function deleteAccount(db: Db, userId: string): Promise<{ ok: true } | { ok: false; blocks: DeletionBlock[] } | { ok: false; error: true }> {
  const status = await loadDeletionStatus(db, userId);
  if (status.blocks.length) return { ok: false, blocks: status.blocks };
  const now = new Date().toISOString();

  // Coach erfährt von der Löschung und entscheidet über die Coaching-Daten (Frist 30 Tage wie bisher)
  for (const c of status.clientOrgs) {
    const { data: open } = await db.from("privacy_requests").select("id").eq("organization_id", c.orgId).eq("user_id", userId).eq("kind", "erasure").in("status", ["open", "in_progress"]).limit(1);
    if (open?.length) await db.from("privacy_requests").update({ client_id: c.clientId, account_deleted_at: now }).eq("id", open[0].id);
    else await db.from("privacy_requests").insert({ user_id: userId, organization_id: c.orgId, client_id: c.clientId, kind: "erasure", account_deleted_at: now });
  }
  // Alte Plattform-Löschanträge sind damit erledigt
  await db.from("privacy_requests").update({ status: "completed", completed_at: now, account_deleted_at: now }).eq("user_id", userId).is("organization_id", null).in("status", ["open", "in_progress"]);

  // Dateien der eigenen Bereiche aus dem Speicher entfernen (Metadaten verschwinden mit dem Bereich)
  if (status.ownedOrgs.length) {
    const { data: files } = await db.from("files").select("bucket, path").in("organization_id", status.ownedOrgs);
    const byBucket = new Map<string, string[]>();
    for (const f of files ?? []) byBucket.set(f.bucket, [...(byBucket.get(f.bucket) ?? []), f.path]);
    for (const [bucket, paths] of byBucket) for (let i = 0; i < paths.length; i += 100) await db.storage.from(bucket).remove(paths.slice(i, i + 100));
    const { error } = await db.from("organizations").delete().in("id", status.ownedOrgs);
    if (error) return { ok: false, error: true };
  }
  // Eigene RPC statt auth.admin.deleteUser: lässt Schutz-Trigger das Nullsetzen von Verweisen zu (Migration 20261219000900)
  const { error } = await db.rpc("delete_user_account", { p_user: userId });
  if (error) return { ok: false, error: true };
  return { ok: true };
}
