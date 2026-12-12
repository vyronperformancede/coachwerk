"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/action-state";
import { planLimitError } from "@/lib/plan-limits";

const errorMap: Record<string, string> = {
  invitation_invalid: "errors.invitationInvalid",
  invitation_used: "errors.invitationUsed",
  invitation_expired: "errors.invitationExpired",
  invitation_email_mismatch: "errors.invitationEmailMismatch",
  adult_confirmation_required: "errors.adultRequired",
  signup_not_completed: "errors.signupNotCompleted",
};

export async function acceptInvitationAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const token = String(form.get("token") ?? "");
  const supabase = await createClient();
  const { data: orgId, error } = await supabase.rpc("accept_invitation", { p_token: token, p_confirm_adult: form.get("adult") === "on" });
  if (error) return { error: planLimitError(error.message) ?? errorMap[error.message] ?? "errors.generic" };
  (await cookies()).set("cw_org", orgId, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
  redirect(form.get("isClient") === "1" ? "/kunde" : "/app");
}
