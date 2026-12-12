"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireSuperAdmin } from "@/server/auth";
import type { ActionState } from "@/lib/action-state";

/** Super-Admin: Bewertung freigeben/ablehnen, nach Meldung behalten/entfernen oder nur die Antwort des Coaches entfernen. */
export async function moderateReviewAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireSuperAdmin();
  const parsed = z.object({
    id: z.string().uuid(), decision: z.enum(["approve", "reject", "keep", "remove", "remove_reply"]), note: z.string().trim().max(1000),
  }).safeParse({ id: form.get("id"), decision: form.get("decision"), note: form.get("note") ?? "" });
  if (!parsed.success) return { error: "errors.validation" };
  const { decision, note } = parsed.data;
  if ((decision === "reject" || decision === "remove") && !note) return { error: "marketplace.reviews.admin.noteRequired" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_moderate_review", { p_review: parsed.data.id, p_action: decision, p_note: note });
  if (error) {
    if (error.message.includes("note_required")) return { error: "marketplace.reviews.admin.noteRequired" };
    if (error.message.includes("not_pending") || error.message.includes("invalid_state")) return { error: "marketplace.reviews.admin.notPending" };
    return { error: "errors.generic" };
  }
  revalidatePath("/admin/bewertungen");
  return { ok: true, message: "marketplace.reviews.admin.done" };
}
