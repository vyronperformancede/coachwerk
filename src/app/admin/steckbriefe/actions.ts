"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireSuperAdmin } from "@/server/auth";
import type { ActionState } from "@/lib/action-state";

export async function reviewListingAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireSuperAdmin();
  const parsed = z.object({
    org: z.string().uuid(), decision: z.enum(["approve", "reject"]), note: z.string().trim().max(1000),
  }).safeParse({ org: form.get("org"), decision: form.get("decision"), note: form.get("note") ?? "" });
  if (!parsed.success) return { error: "errors.validation" };
  const approve = parsed.data.decision === "approve";
  if (!approve && !parsed.data.note) return { error: "marketplace.admin.noteRequired" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_review_listing", { p_org: parsed.data.org, p_approve: approve, p_note: parsed.data.note });
  if (error) {
    if (error.message.includes("note_required")) return { error: "marketplace.admin.noteRequired" };
    if (error.message.includes("not_pending")) return { error: "marketplace.admin.notPending" };
    return { error: "errors.generic" };
  }
  revalidatePath("/admin/steckbriefe");
  return { ok: true, message: approve ? "marketplace.admin.approved" : "marketplace.admin.rejected" };
}
