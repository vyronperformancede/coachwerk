"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createServiceClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import { requireSuperAdmin } from "@/server/auth";
import { DEMO_ROLES, DEMO_SHORT_PATH, findDemoAccount, hashDemoToken, newDemoToken, repairDemoAccount } from "@/server/demo";
import type { ActionState } from "@/lib/action-state";

const roleSchema = z.enum(DEMO_ROLES);

/** Erzeugt (bzw. ersetzt) den Demo-Link einer Rolle. Der Link wird nur in dieser Antwort zurückgegeben. */
export async function createDemoLinkAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const admin = await requireSuperAdmin();
  const role = roleSchema.safeParse(form.get("role"));
  if (!role.success) return { error: "errors.validation" };
  const db = createServiceClient();
  const account = await findDemoAccount(db, role.data);
  if (!account) return { error: "demo.admin.errors.noAccount" };
  // Demo-Kennzeichen setzen (Datenbank-Sperren greifen über das JWT)
  if (!(await repairDemoAccount(db, account.userId, account.email))) return { error: "errors.generic" };

  const token = newDemoToken();
  const now = new Date().toISOString();
  const { error: revokeError } = await db.from("demo_access_links").update({ revoked_at: now }).eq("role", role.data).is("revoked_at", null);
  if (revokeError) return { error: "errors.generic" };
  const { error } = await db.from("demo_access_links").insert({
    role: role.data, token_hash: hashDemoToken(token), created_by: admin.id,
  });
  if (error) return { error: "errors.generic" };
  await db.from("audit_logs").insert({ actor_id: admin.id, action: "demo_link.created", entity_type: "demo_access_link", entity_id: role.data });
  revalidatePath("/admin/demo");
  const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  return { ok: true, message: "demo.admin.created", data: { role: role.data, link: `${site}/demo/${token}` } };
}

export async function revokeDemoLinkAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const admin = await requireSuperAdmin();
  const role = roleSchema.safeParse(form.get("role"));
  if (!role.success) return { error: "errors.validation" };
  const db = createServiceClient();
  const { error } = await db.from("demo_access_links").update({ revoked_at: new Date().toISOString() }).eq("role", role.data).is("revoked_at", null);
  if (error) return { error: "errors.generic" };
  await db.from("audit_logs").insert({ actor_id: admin.id, action: "demo_link.revoked", entity_type: "demo_access_link", entity_id: role.data });
  revalidatePath("/admin/demo");
  return { ok: true, message: "demo.admin.revoked" };
}

/** Schaltet die Kurzadresse der Rolle frei (z. B. /demo-coach, ohne Geheimcode); ersetzt einen geheimen Link. */
export async function createShortDemoLinkAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const admin = await requireSuperAdmin();
  const role = roleSchema.safeParse(form.get("role"));
  if (!role.success) return { error: "errors.validation" };
  const db = createServiceClient();
  const account = await findDemoAccount(db, role.data);
  if (!account) return { error: "demo.admin.errors.noAccount" };
  if (!(await repairDemoAccount(db, account.userId, account.email))) return { error: "errors.generic" };
  const { error: revokeError } = await db.from("demo_access_links").update({ revoked_at: new Date().toISOString() }).eq("role", role.data).is("revoked_at", null);
  if (revokeError) return { error: "errors.generic" };
  const { error } = await db.from("demo_access_links").insert({ role: role.data, short: true, token_hash: null, created_by: admin.id });
  if (error) return { error: "errors.generic" };
  await db.from("audit_logs").insert({ actor_id: admin.id, action: "demo_link.short_enabled", entity_type: "demo_access_link", entity_id: role.data });
  revalidatePath("/admin/demo");
  const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  return { ok: true, message: "demo.admin.shortCreated", data: { role: role.data, link: `${site}${DEMO_SHORT_PATH[role.data]}` } };
}
