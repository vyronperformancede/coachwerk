"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import type { ActionState } from "@/lib/action-state";

export async function updateOrgPrivacyRequestAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await requirePermission("privacy.manage");
  const parsed = z.object({ id: z.uuid(), status: z.enum(["open", "in_progress", "completed", "rejected"]) }).safeParse({ id: form.get("id"), status: form.get("status") });
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("privacy_requests")
    .update({ status: parsed.data.status, completed_at: ["completed", "rejected"].includes(parsed.data.status) ? new Date().toISOString() : null })
    .eq("id", parsed.data.id).eq("organization_id", membership.organizationId).select("id");
  if (error || !data?.length) return { error: "errors.forbidden" };
  await supabase.rpc("log_event", { p_org: membership.organizationId, p_action: `privacy_request.${parsed.data.status}`, p_entity_type: "privacy_request", p_entity_id: parsed.data.id });
  revalidatePath("/app/datenschutz");
  return { ok: true };
}
