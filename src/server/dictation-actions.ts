"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { DICTATION_MODES } from "@/lib/dictation";
import type { ActionState } from "@/lib/action-state";

/** Diktat für das Team ein-/ausschalten (Organisation entscheidet als Verantwortliche über die Verarbeitung). */
export async function saveDictationModeAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { user, membership } = await requirePermission("organization.manage");
  const parsed = z.enum(DICTATION_MODES).safeParse(form.get("mode"));
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("organization_ai_settings").upsert({
    organization_id: membership.organizationId, dictation_mode: parsed.data, changed_by: user.id, changed_at: new Date().toISOString(),
  });
  if (error) return { error: "errors.generic" };
  revalidatePath("/app/einstellungen");
  return { ok: true, message: "bizTools.dictation.saved" };
}
