import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";
import { viewAsRoleOfSlug } from "@/lib/admin-ops/view-as";

export type OrgRole = Database["public"]["Enums"]["org_role"];
export const ACTIVE_ORG_COOKIE = "cw_org";
export const STAFF_ROLES: OrgRole[] = ["owner", "coach", "assistant_coach", "staff", "nutrition_coach"];

export const getSessionUser = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return data.user ?? null;
});

/** Gesperrtes Konto (Super-Admin)? Wird einmal pro Anfrage geprüft. */
export const isAccountLocked = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_account_locked");
  return data === true;
});

export async function requireUser() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (await isAccountLocked()) redirect("/auth/gesperrt");
  return user;
}

export const getProfile = cache(async () => {
  const user = await getSessionUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("*").eq("id", user.id).single();
  return data;
});

export interface Membership {
  memberId: string;
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  accentColor: string | null;
  role: OrgRole;
  /** "personal" = persönlicher Bereich eines Selbst-Trackers (Nutzer ist dort Kunde von sich selbst). */
  kind: "coach" | "personal";
}

export const getMemberships = cache(async (): Promise<Membership[]> => {
  const user = await getSessionUser();
  if (!user) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organization_members")
    .select("id, role, organization_id, organizations!inner(name, slug, accent_color, status, kind)")
    .eq("user_id", user.id)
    .eq("status", "active");
  // Bei Datenbankfehler nicht „keine Organisation“ annehmen (würde bestehende Coaches ins Onboarding schicken).
  if (error) throw new Error("memberships_unavailable");
  return (data ?? [])
    .filter((m) => m.organizations.status === "active")
    .map((m) => ({
      memberId: m.id,
      organizationId: m.organization_id,
      organizationName: m.organizations.name,
      organizationSlug: m.organizations.slug,
      accentColor: m.organizations.accent_color,
      role: m.role,
      kind: m.organizations.kind === "personal" ? "personal" : "coach",
    }));
});

/** Aktive Organisation (Cookie-Auswahl, sonst erste passende Mitgliedschaft). */
export async function getActiveMembership(kind: "staff" | "client"): Promise<Membership | null> {
  const preferred = (await cookies()).get(ACTIVE_ORG_COOKIE)?.value;
  const all = (await getMemberships()).filter((m) => (kind === "staff" ? STAFF_ROLES.includes(m.role) : m.role === "client"))
    // Test-Bereiche der Super-Admin-Ansicht nur, wenn ausdrücklich gewählt (sonst landet der Admin wie bisher im Admin-Bereich)
    .filter((m) => m.organizationId === preferred || !viewAsRoleOfSlug(m.organizationSlug))
    // Selbst-Tracker mit Coach: die Betreuung beim Coach hat Vorrang vor dem persönlichen Bereich
    .sort((a, b) => Number(a.kind === "personal") - Number(b.kind === "personal"));
  return all.find((m) => m.organizationId === preferred) ?? all[0] ?? null;
}

export const getPermissions = cache(async (orgId: string): Promise<Set<string>> => {
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_permissions", { p_org: orgId });
  return new Set(data ?? []);
});

/** Staff-Bereich: angemeldet + Teammitglied, sonst Weiterleitung. */
export async function requireStaff() {
  const user = await requireUser();
  const membership = await getActiveMembership("staff");
  if (!membership) {
    const client = await getActiveMembership("client");
    if (client) redirect("/kunde");
    // Plattform-Admins ohne eigene Organisation landen im Super-Admin-Bereich statt im Onboarding
    redirect((await isSuperAdmin()) ? "/admin" : "/onboarding");
  }
  const permissions = await getPermissions(membership.organizationId);
  return { user, membership, permissions };
}

export async function requirePermission(permission: string) {
  const ctx = await requireStaff();
  if (!ctx.permissions.has(permission)) redirect("/app?denied=1");
  return ctx;
}

export const isSuperAdmin = cache(async () => {
  const user = await getSessionUser();
  if (!user) return false;
  const supabase = await createClient();
  const { data } = await supabase.from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle();
  return Boolean(data);
});

/** Kundenbereich: angemeldet + Kunde einer Organisation; liefert die eigene Kundenakte. */
export const requireClient = cache(async () => {
  const user = await requireUser();
  const membership = await getActiveMembership("client");
  if (!membership) redirect("/kunde");
  const supabase = await createClient();
  const { data: me } = await supabase
    .from("clients")
    .select("id, first_name, last_name, avatar_file_id")
    .eq("organization_id", membership.organizationId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!me) redirect("/kunde");
  return { user, membership, clientId: me.id, firstName: me.first_name, lastName: me.last_name, avatarFileId: me.avatar_file_id };
});

/**
 * Super-Admin-Bereich: nur Plattform-Admins mit abgeschlossener Zwei-Faktor-Anmeldung (aal2).
 * Ohne eingerichtete MFA Weiterleitung zu den Einstellungen.
 */
export const requireSuperAdmin = cache(async () => {
  const user = await requireUser();
  if (!(await isSuperAdmin())) redirect("/app?denied=1");
  const supabase = await createClient();
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel !== "aal2") redirect("/sicherheit?mfa=admin");
  return user;
});
