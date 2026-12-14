"use server";

import { demoBlocked } from "@/server/demo";
import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import { emailInvitation } from "@/server/invitation-email";
import { requirePermission } from "@/server/auth";
import type { ActionState } from "@/lib/action-state";

const TEAM_ROLES = ["coach", "assistant_coach", "staff", "nutrition_coach"] as const;

export async function inviteTeamMemberAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const demo = await demoBlocked();
  if (demo) return demo;
  const { membership, user } = await requirePermission("team.manage");
  const parsed = z.object({ email: z.string().trim().toLowerCase().email(), role: z.enum(TEAM_ROLES) })
    .safeParse({ email: form.get("email"), role: form.get("role") });
  if (!parsed.success) return { error: "errors.validation", fieldErrors: { email: "errors.invalidEmail" } };
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + 7 * 86_400_000);
  const supabase = await createClient();
  const { error } = await supabase.from("invitations").insert({
    organization_id: membership.organizationId, email: parsed.data.email, role: parsed.data.role,
    token_hash: createHash("sha256").update(token).digest("hex"), invited_by: user.id,
    expires_at: expiresAt.toISOString(),
  });
  if (error) return { error: "errors.generic" };
  const link = `${publicEnv.NEXT_PUBLIC_SITE_URL}/einladung/${token}`;
  const emailed = await emailInvitation({
    organizationId: membership.organizationId, organizationName: membership.organizationName,
    email: parsed.data.email, link, expiresAt, kind: "team",
  });
  revalidatePath("/app/team");
  return { ok: true, data: { link, emailedTo: emailed ? parsed.data.email : "" } };
}

export async function revokeInvitationAction(form: FormData) {
  await requirePermission("team.manage");
  const id = z.string().uuid().parse(form.get("id"));
  const supabase = await createClient();
  await supabase.from("invitations").update({ revoked_at: new Date().toISOString() }).eq("id", id);
  revalidatePath("/app/team");
}

export async function changeRoleAction(form: FormData) {
  await requirePermission("team.manage");
  const id = z.string().uuid().parse(form.get("id"));
  const role = z.enum(TEAM_ROLES).parse(form.get("role"));
  const supabase = await createClient();
  await supabase.from("organization_members").update({ role }).eq("id", id);
  revalidatePath("/app/team");
}

export async function setPermissionOverrideAction(form: FormData) {
  const { membership } = await requirePermission("team.manage");
  const memberId = z.string().uuid().parse(form.get("memberId"));
  const key = z.string().regex(/^[a-z_]+\.[a-z_]+$/).parse(form.get("key"));
  const value = z.enum(["default", "grant", "deny"]).parse(form.get("value"));
  const supabase = await createClient();
  if (value === "default") {
    await supabase.from("member_permission_overrides").delete().eq("member_id", memberId).eq("permission_key", key);
  } else {
    await supabase.from("member_permission_overrides").upsert({
      member_id: memberId, organization_id: membership.organizationId, permission_key: key, granted: value === "grant",
    });
  }
  revalidatePath(`/app/team`);
}
