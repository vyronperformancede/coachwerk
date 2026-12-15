import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { User } from "@supabase/supabase-js";
import { createServiceClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/server/auth";

/**
 * Demo-Zugang per Link (Präsentationen). Demo-Konten tragen app_metadata.demo = true
 * (nur per Service-Role setzbar, steht im JWT und wird von der Datenbank ausgewertet).
 */
export const DEMO_ROLES = ["coach", "client", "self"] as const;
export type DemoRole = (typeof DEMO_ROLES)[number];

export const DEMO_TARGET: Record<DemoRole, string> = { coach: "/app", client: "/kunde", self: "/kunde" };

/** Kurzadressen (ohne Geheimcode), nur aktiv, wenn für die Rolle ein Kurzlink freigeschaltet ist. */
export const DEMO_SHORT_PATH: Record<DemoRole, string> = { coach: "/demo-coach", client: "/demo-klient", self: "/demo-selbst" };

/** Token-Format im Link: 43 Zeichen base64url (256 Bit). */
export const DEMO_TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

export function isDemoUser(user: Pick<User, "app_metadata"> | null | undefined): boolean {
  return user?.app_metadata?.demo === true;
}

/** Ist die aktuelle Sitzung ein Demo-Konto? */
export async function isDemoSession(): Promise<boolean> {
  return isDemoUser(await getSessionUser());
}

/** Für Server Actions: im Demo-Zugang gesperrte Aktion → Fehlermeldung, sonst null. */
export async function demoBlocked(): Promise<{ ok: false; error: string } | null> {
  return (await isDemoSession()) ? { ok: false, error: "demo.blocked" } : null;
}

export function hashDemoToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function newDemoToken(): string {
  return randomBytes(32).toString("base64url");
}

type Service = ReturnType<typeof createServiceClient>;

/**
 * Sucht das Demo-Konto einer Rolle: nur Organisationen mit is_demo.
 * coach = Inhaber der Demo-Coach-Organisation, client = Kundin mit App-Zugang darin, self = Selbst-Tracker mit persönlichem Demo-Bereich.
 */
export async function findDemoAccount(db: Service, role: DemoRole): Promise<{ userId: string; email: string } | null> {
  const { data: orgs } = await db.from("organizations").select("id, kind").eq("is_demo", true).eq("status", "active");
  const wanted = (orgs ?? []).filter((o) => (role === "self" ? o.kind === "personal" : o.kind === "coach")).map((o) => o.id);
  if (wanted.length === 0) return null;
  const { data: members } = await db.from("organization_members").select("user_id, role, created_at")
    .in("organization_id", wanted).eq("status", "active").eq("role", role === "coach" ? "owner" : "client")
    .order("created_at", { ascending: true });
  for (const m of members ?? []) {
    if (!m.user_id || !(await isDemoOnlyUser(db, m.user_id))) continue;
    const { data } = await db.auth.admin.getUserById(m.user_id);
    if (data.user?.email) return { userId: m.user_id, email: data.user.email };
  }
  return null;
}

/** Sicherheitsprüfung: Konto ist nur in Demo-Organisationen Mitglied und kein Plattform-Admin. */
export async function isDemoOnlyUser(db: Service, userId: string): Promise<boolean> {
  const [{ data: members }, { data: admin }] = await Promise.all([
    db.from("organization_members").select("organization_id, organizations!inner(is_demo)").eq("user_id", userId),
    db.from("platform_admins").select("user_id").eq("user_id", userId).maybeSingle(),
  ]);
  if (admin) return false;
  const list = members ?? [];
  return list.length > 0 && list.every((m) => m.organizations.is_demo === true);
}

/**
 * Stellt das Demo-Konto vor jeder Link-Anmeldung wieder her: Demo-Kennzeichen, ursprüngliche E-Mail,
 * keine Sperre, keine von Besuchern eingerichteten 2FA-Faktoren (sonst wäre der nächste Besucher ausgesperrt).
 */
export async function repairDemoAccount(db: Service, userId: string, email: string): Promise<boolean> {
  const { data } = await db.auth.admin.getUserById(userId);
  const user = data.user;
  if (!user) return false;
  const { data: factors } = await db.auth.admin.mfa.listFactors({ userId });
  for (const f of factors?.factors ?? []) await db.auth.admin.mfa.deleteFactor({ id: f.id, userId });
  const needsUpdate = user.app_metadata?.demo !== true || user.email !== email || Boolean(user.new_email) || Boolean(user.banned_until && Date.parse(user.banned_until) > Date.now());
  if (!needsUpdate) return true;
  const { error } = await db.auth.admin.updateUserById(userId, {
    email, email_confirm: true, ban_duration: "none",
    app_metadata: { ...user.app_metadata, demo: true },
  });
  return !error;
}
