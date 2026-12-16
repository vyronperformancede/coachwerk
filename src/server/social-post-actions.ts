"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import type { ActionState } from "@/lib/action-state";

/** Kunden um die Freigabe für einen Erfolgspost bitten (Zugriff + Fortschritt-Recht prüft die Datenbank). */
export async function requestSocialConsentAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff();
  const parsed = z.string().uuid().safeParse(form.get("clientId"));
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("request_social_consent", { p_client: parsed.data });
  if (error) return { error: error.message.includes("no_account") ? "socialPost.coach.noAccount" : error.message.includes("forbidden") ? "errors.forbidden" : "errors.generic" };
  revalidatePath(`/app/kunden/${parsed.data}`);
  revalidatePath(`/app/kunden/${parsed.data}/erfolgspost`);
  if (data === "recent") return { error: "socialPost.coach.recent" };
  if (data === "exists") return { error: "socialPost.coach.exists" };
  return { ok: true, message: "socialPost.coach.requested" };
}
